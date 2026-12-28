import { execute, foldingOf, isEnd, sectionOfGroup, visible, zoneAt, templateIn, sizeOf, type Command, type Doc, type Part } from '@chatdraw/core'
import { measure, type Words } from '../canvas/renderer.ts'
import type { View } from '../canvas/view.ts'
import type { Editor } from '../editor/editor.ts'
import { FIRST_COLUMNS, lookOf, newTable, presetOf, zoneOf } from '../editor/shapes.ts'
import { $ } from '../shared/dom.ts'
import { t } from '../shared/i18n.ts'
import type { SyncClient } from '../shared/sync.ts'

/** The document with the text being typed. Even an empty name or trailing spaces, which cannot be saved, must show while typing. */
function withText(doc: Doc, id: string, part: Part, text: string): Doc {
  const zone = zoneOf(id)
  if (zone) return { ...doc, zones: { ...doc.zones, [zone]: { ...doc.zones[zone], id: zone, title: text } } }
  // Even when empty, there must be a place for the text.
  const fields = part === 'columns' ? { columns: text.split('\n') } : part === 'note' ? { note: text || ' ' } : { label: text }
  const [group, edge, node] = [doc.groups[id], doc.edges[id], doc.nodes[id]]
  if (group) return { ...doc, groups: { ...doc.groups, [id]: { ...group, ...fields } } }
  if (edge) return { ...doc, edges: { ...doc.edges, [id]: { ...edge, label: text || ' ' } } }
  if (!node) return doc
  const next = { ...node, ...fields }
  // An item in a Venn diagram grows from its center.
  if (node.in) next.x += (sizeOf(node).w - sizeOf(next).w) / 2
  return { ...doc, nodes: { ...doc.nodes, [id]: next } }
}

interface Session {
  id: string
  part: Part
  /** The document to put the text on. It already has the size and position of the finished text, so that nothing moves when editing ends. */
  base: (text: string) => Doc
  commit: (text: string) => void
  hint: 'typing' | 'table' | 'naming' | 'writing'
}

/**
 * The input for editing canvas text in place. It is a real textarea, so that the browser handles Korean composition.
 * Its position and look come straight from the text as drawn, and the canvas does not draw that text meanwhile.
 * changed is called when the input opens or closes and the hint has to be updated.
 */
export function setupLabel(edit: Editor, view: View, sync: SyncClient, changed: () => void) {
  const overlay = $('#overlay')
  const label = $<HTMLTextAreaElement>('#label')
  let session: Session | undefined

  /** The lines in which the text being edited will be drawn */
  const written = () => {
    const shape = session && view.scene.shapes.find((s) => s.id === session!.id && s.kind !== 'area')
    const words = (shape?.prims ?? []).filter((p): p is Words => p.kind === 'text' && p.part === session!.part)
    // A column line is split into name, type and keys. The first one tells where the line is.
    const lines = session?.part === 'columns' ? words.filter((p, i) => p.y !== words[i - 1]?.y) : words
    return shape && lines.length ? { shape, lines } : undefined
  }

  function place() {
    const now = written()
    if (!now) return
    const { shape, lines } = now
    const { family } = view.scene.theme.font
    const { zoom } = view.camera
    const first = lines[0]!
    // A long title that is cut off on the canvas is shown in full while typing.
    const table = session!.part === 'columns'
    const texts = lines.length > 1 && !table ? lines.map((line) => line.text) : (label.value || label.placeholder).split('\n')
    // A little extra keeps rounding errors from wrapping a line. 4px is the padding on both sides.
    const width = Math.max(first.size / 2, ...texts.map((text) => measure({ ...first, text }, family).w)) * zoom + 5
    // The browser rounds the baseline and height of text to screen pixels. The same rounding is needed to keep the text still.
    const snap = (v: number) => Math.round(v * devicePixelRatio) / devicePixelRatio
    const { base, up, down } = measure({ ...first, size: first.size * zoom }, family)
    const tall = snap(up) + snap(down)
    const line = lines.length > 1 ? (lines[1]!.y - first.y) * zoom : tall
    const { x, y } = view.toScreen(shape.x + first.x, shape.y + first.y)
    const middle = first.align === 'middle'
    const [left, top] = [middle ? x - width / 2 : x - 2, snap(y + base) - snap(up) - (line - tall) / 2]
    const { turned } = shape
    const c = turned && view.toScreen(turned.cx, turned.cy)
    label.rows = lines.length
    Object.assign(label.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      font: `${first.weight} ${first.size * zoom}px/${line}px ${family}`,
      color: first.color,
      opacity: String(shape.opacity ?? 1),
      textAlign: middle ? 'center' : 'left',
      whiteSpace: lines.length > 1 && !table ? 'pre-wrap' : 'pre',
      transformOrigin: c ? `${c.x - left}px ${c.y - top}px` : '',
      transform: c ? `rotate(${turned.angle}deg)` : '',
    })
  }

  /** Shows the text in the diagram as it is typed. Also called when someone else changes the diagram. */
  function redraw() {
    if (!session) return
    const doc = withText(session.base(label.value.trim()), session.id, session.part, label.value)
    foldingOf(doc, sync.doc)
    view.show(doc)
    // Something removed by someone else can no longer be edited.
    if (written()) place()
    else close(false)
  }

  function open(next: Session, value: string) {
    close(true)
    session = next
    view.writing = next
    edit.typing = true
    label.hidden = false
    label.dataset['hint'] = next.hint
    label.maxLength = next.hint === 'writing' ? 5000 : 80
    label.placeholder = next.hint === 'writing' && next.part !== 'columns' ? '' : next.part === 'columns' ? t().columnHint : next.part === 'note' ? t().noteHint : t().nameHint
    label.value = value
    redraw()
    const size = written()?.lines[0]!.size
    // If the text is too small to read, zooms in toward it.
    if (size && size * view.camera.zoom < 7) view.closeUp({ x: label.offsetLeft, y: label.offsetTop }, 12 / size)
    changed()
    // Avoids the focus going back to the canvas as the pointer event ends.
    setTimeout(() => (label.focus(), label.select()))
  }
  function close(save: boolean) {
    const now = session
    if (!now) return
    session = view.writing = undefined
    edit.typing = false
    label.hidden = true
    if (save) now.commit(label.value.trim())
    view.show(sync.doc, true)
    view.repaint()
    changed()
    overlay.focus()
  }
  let tabbed = 0
  /** The next one of the same kind in reading order: top to bottom, and left to right within a row. */
  function neighbor(id: string, step: number) {
    const now = view.scene.shapes.find((s) => s.id === id && s.kind !== 'area')
    if (!now) return
    const rest = view.scene.shapes
      .filter((s) => s.kind === now.kind && (s.kind !== 'edge' || sync.doc.edges[s.id]) && s.prims.some((p) => p.kind === 'text' && p.part === 'name'))
      .map((shape) => ({ shape, x: shape.bounds.x + shape.bounds.w / 2, y: shape.bounds.y + shape.bounds.h / 2 }))
      .sort((a, b) => a.y - b.y)
    let [row, top] = [0, rest[0]?.y ?? 0]
    const order = rest
      .map((s) => {
        if (s.y - top > 30) [row, top] = [row + 1, s.y]
        return { ...s, row }
      })
      .sort((a, b) => a.row - b.row || a.x - b.x)
    return order[order.findIndex((s) => s.shape === now) + step]?.shape
  }

  label.onblur = () => close(true)
  label.oninput = () => {
    // Names and notes are stored as one line. Pasted lines are joined.
    if (session?.hint !== 'writing' && label.value.includes('\n')) label.value = label.value.replace(/\s*\n\s*/g, ' ')
    redraw()
  }
  label.onkeydown = (e) => {
    e.stopPropagation()
    if (!session || (e.isComposing && e.key !== 'Tab')) return
    const { id, hint } = session
    if (e.key === 'Tab') {
      e.preventDefault()
      // During Korean composition, the browser sends the same key once more.
      if (e.timeStamp - tabbed < 50) return
      tabbed = e.timeStamp
      const next = neighbor(id, e.shiftKey ? -1 : 1)
      close(true)
      if (!next) return
      edit.select(next.id)
      edit.onEdit(next.id)
      if (!view.contains(next.bounds)) view.reveal(next.bounds)
      return
    }
    if (e.key !== 'Escape' && (e.key !== 'Enter' || (hint === 'writing' && !e.metaKey && !e.ctrlKey))) return
    e.preventDefault()
    close(true)
    if ((hint === 'typing' || hint === 'table') && e.key === 'Enter' && e.shiftKey) edit.onEdit(id, sync.doc.nodes[id]?.columns ? 'columns' : 'note')
  }

  edit.onDraw = (at, shape, { from, side, keepEmpty }) => {
    const id = crypto.randomUUID()
    const source = from ? sync.doc.nodes[from] : undefined
    const table = shape === 'rect' && (source ? source.columns && { columns: FIRST_COLUMNS } : newTable(sync.doc))
    const draw = (label: string): Command => ({ type: 'add_node', id, label, shape, ...(source ? lookOf(source) : edit.look), ...table, ...presetOf(shape, at) })
    const commit = (text: string) => {
      if (!text && !keepEmpty) return
      const edge = crypto.randomUUID()
      const link: Command[] = from && isEnd(sync.doc, from) ? [{ type: 'connect', id: edge, from, to: id }] : []
      if (link.length && side) link.push({ type: 'update_edge', id: edge, sides: { from: side } })
      edit.run(draw(text), ...link)
      edit.select(id)
    }
    // Shows which shape will be created, even while its name is typed.
    open({ id, part: 'name', hint: table ? 'table' : 'typing', base: () => (edit.show(draw('')), view.doc!), commit }, '')
  }

  const write = (id: string, at: { x: number; y: number }, label: string): Command => ({ type: 'add_node', id, label, shape: 'text', ...edit.look, x: Math.round(at.x), y: Math.round(at.y) })
  const drawText = (at: { x: number; y: number }, label: string, id: string = crypto.randomUUID()) => {
    edit.run(write(id, at, label))
    edit.select(id)
  }
  edit.onText = (at) => {
    const id = crypto.randomUUID()
    open({ id, part: 'name', hint: 'writing', base: () => (edit.show(write(id, at, '')), view.doc!), commit: (text) => text && drawText(at, text, id) }, '')
  }

  edit.onEdit = (id, wanted = 'name') => {
    const zone = zoneOf(id)
    const group = sync.doc.groups[id]
    const edge = sync.doc.edges[id]
    const node = group ? undefined : visible(sync.doc).nodes[id]
    const noted = Boolean(node && node.shape !== 'text' && !node.set)
    // In a table, the columns come after the name instead of the note.
    // The figures of a Venn diagram have a sentence under the title.
    const figure = group && !group.template && templateIn(sync.doc, sectionOfGroup(sync.doc, id)).flow === 'sets'
    const part = node?.columns && wanted === 'columns' ? 'columns' : wanted === 'note' && (noted || figure) ? 'note' : 'name'
    /** Something that cannot be empty is restored if left empty. */
    const start = (now: string, command: (text: string) => Command | false, hint: Session['hint'] = 'naming') =>
      open(
        {
          id,
          part,
          hint,
          base(text) {
            const next = command(text)
            if (!next || next.type === 'remove') return sync.doc
            try {
              return execute(sync.doc, [next], sync.self)
            } catch {
              return sync.doc // Someone else removed it. There is no text left to draw, so the input closes.
            }
          },
          commit(text) {
            const next = text !== now && command(text)
            if (next) edit.run(next)
          },
        },
        now,
      )
    if (zone) {
      const at = zoneAt(zone)
      const own = templateIn(sync.doc, at.section).zones.find((z) => z.id === at.zone)
      if (own) start(sync.doc.zones[zone]?.title ?? own.title[sync.doc.meta.lang], (title) => title !== '' && { type: 'set_zone', id: zone, title })
    } else if (group) {
      if (part === 'note') start(group.note ?? '', (note) => ({ type: 'update_group', id, note: note || null }))
      else start(group.label, (label) => label !== '' && { type: 'update_group', id, label }, figure ? 'typing' : 'naming')
    } else if (edge) start(edge.label ?? '', (label) => ({ type: 'update_edge', id, label: label || null }))
    else if (!node) return
    else if (part === 'columns')
      start(
        node.columns!.join('\n'),
        (text) => {
          const columns = text
            .split('\n')
            .map((line) => line.trim().slice(0, 80))
            .filter(Boolean)
          return columns.length > 0 && { type: 'update_node', id, columns: columns.slice(0, 60) }
        },
        'writing',
      )
    else if (part === 'note') start(node.note ?? '', (note) => ({ type: 'update_node', id, note: note || null }))
    else if (node.shape === 'text') start(node.label, (label) => (label ? { type: 'update_node', id, label } : { type: 'remove', id }), 'writing')
    else start(node.label, (label) => (label !== '' || !node.set) && { type: 'update_node', id, label }, node.columns ? 'table' : noted ? 'typing' : 'naming')
  }

  return { close, drawText, place, redraw }
}
