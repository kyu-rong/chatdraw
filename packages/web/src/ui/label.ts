import { foldingOf, visible, zoneAt, templateIn, sizeOf, type Command, type Doc, type Part } from '@any-draw/core'
import { measure, type Words } from '../canvas/renderer.ts'
import type { View } from '../canvas/view.ts'
import type { Editor } from '../editor/editor.ts'
import { lookOf, presetOf, zoneOf } from '../editor/shapes.ts'
import { $ } from '../shared/dom.ts'
import { t } from '../shared/i18n.ts'
import type { SyncClient } from '../shared/sync.ts'

/** 고치는 동안 보여 줄 문서. 도형의 크기와 자리는 다 쓴 뒤에 맞추므로, 쓰는 동안 주변이 움직이지 않는다. */
function withText(doc: Doc, id: string, part: Part, text: string): Doc {
  const zone = zoneOf(id)
  if (zone) return { ...doc, zones: { ...doc.zones, [zone]: { ...doc.zones[zone], id: zone, title: text } } }
  // 비어 있어도 글자가 놓일 자리는 있어야 한다.
  const fields = part === 'note' ? { note: text || ' ' } : { label: text }
  const [group, edge, node] = [doc.groups[id], doc.edges[id], doc.nodes[id]]
  if (group) return { ...doc, groups: { ...doc.groups, [id]: { ...group, ...fields } } }
  if (edge) return { ...doc, edges: { ...doc.edges, [id]: { ...edge, label: text || ' ' } } }
  if (!node) return doc
  const next = { ...node, ...fields }
  // 벤 다이어그램의 항목은 가운데를 기준으로 늘어난다.
  if (node.in) next.x += (sizeOf(node).w - sizeOf(next).w) / 2
  return { ...doc, nodes: { ...doc.nodes, [id]: next } }
}

interface Session {
  id: string
  part: Part
  /** 글자를 얹을 문서 */
  base: () => Doc
  commit: (text: string) => void
  hint: 'typing' | 'naming' | 'writing'
}

/**
 * 캔버스의 글자를 그 자리에서 고치는 입력창. 한글 조합 입력을 브라우저에 맡기기 위해 실제 textarea를 띄운다.
 * 자리와 모양은 화면에 그려질 글자에서 그대로 가져오고, 캔버스는 그동안 그 글자를 그리지 않는다.
 * changed는 입력창이 열리거나 닫혀 안내를 다시 보여 줘야 할 때 부른다.
 */
export function setupLabel(edit: Editor, view: View, sync: SyncClient, changed: () => void) {
  const overlay = $('#overlay')
  const label = $<HTMLTextAreaElement>('#label')
  let session: Session | undefined

  /** 지금 고치는 글자가 그려질 줄들 */
  const written = () => {
    const shape = session && view.scene.shapes.find((s) => s.id === session!.id && s.kind !== 'area')
    const lines = (shape?.prims ?? []).filter((p): p is Words => p.kind === 'text' && p.part === session!.part)
    return shape && lines.length ? { shape, lines } : undefined
  }

  function place() {
    const now = written()
    if (!now) return
    const { shape, lines } = now
    const { family } = view.scene.theme.font
    const { zoom } = view.camera
    const first = lines[0]!
    // 캔버스에서는 잘려 보이던 긴 제목도 쓰는 동안에는 끝까지 보인다.
    const texts = lines.length > 1 ? lines.map((line) => line.text) : (label.value || label.placeholder).split('\n')
    // 소수점 아래의 오차로 줄이 바뀌지 않게 조금 넉넉히 잡는다. 4px은 양옆의 여백이다.
    const width = Math.max(first.size / 2, ...texts.map((text) => measure({ ...first, text }, family).w)) * zoom + 5
    // 브라우저는 글자의 기준선과 높이를 화면의 픽셀에 맞춘다. 같은 픽셀에 맞춰야 글자가 움직이지 않는다.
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
      whiteSpace: lines.length > 1 ? 'pre-wrap' : 'pre',
      transformOrigin: c ? `${c.x - left}px ${c.y - top}px` : '',
      transform: c ? `rotate(${turned.angle}deg)` : '',
    })
  }

  /** 쓰는 대로 그림에 얹어 보여 준다. 다른 사람이 그림을 바꿨을 때도 부른다. */
  function redraw() {
    if (!session) return
    const doc = withText(session.base(), session.id, session.part, label.value)
    foldingOf(doc, sync.doc)
    view.show(doc)
    // 다른 사람이 지운 것은 더 고칠 수 없다.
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
    label.placeholder = next.hint === 'writing' ? '' : next.part === 'note' ? t().noteHint : t().nameHint
    label.value = value
    redraw()
    const size = written()?.lines[0]!.size
    // 너무 작아 읽을 수 없으면 그 글자를 향해 확대한다.
    if (size && size * view.camera.zoom < 7) view.closeUp({ x: label.offsetLeft, y: label.offsetTop }, 12 / size)
    changed()
    // 포인터 이벤트가 끝나며 캔버스로 포커스가 돌아가는 것을 피한다.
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
  label.onblur = () => close(true)
  label.oninput = () => {
    // 이름과 설명은 한 줄로 저장한다. 여러 줄을 붙여 넣으면 이어 붙인다.
    if (session?.hint !== 'writing' && label.value.includes('\n')) label.value = label.value.replace(/\s*\n\s*/g, ' ')
    redraw()
  }
  label.onkeydown = (e) => {
    e.stopPropagation()
    if (e.isComposing || !session) return
    const { id, hint } = session
    if (e.key !== 'Escape' && (e.key !== 'Enter' || (hint === 'writing' && !e.metaKey && !e.ctrlKey))) return
    e.preventDefault()
    close(true)
    if (hint === 'typing' && e.key === 'Enter' && e.shiftKey) edit.onEdit(id, 'note')
  }

  edit.onDraw = (at, shape, { from, keepEmpty }) => {
    const id = crypto.randomUUID()
    const source = from ? sync.doc.nodes[from] : undefined
    const draw = (label: string): Command => ({ type: 'draw_node', id, label, shape, ...(source ? lookOf(source) : edit.look), ...presetOf(shape, at) })
    const commit = (text: string) => {
      if (!text && !keepEmpty) return
      edit.run(draw(text), ...(from && sync.doc.nodes[from] ? [{ type: 'connect', id: crypto.randomUUID(), from, to: id } as Command] : []))
      edit.select(id)
    }
    // 이름을 쓰는 동안에도 어떤 도형이 생길지 보이게 한다.
    open({ id, part: 'name', hint: 'typing', base: () => (edit.show(draw('')), view.doc!), commit }, '')
  }

  const write = (id: string, at: { x: number; y: number }, label: string): Command => ({ type: 'draw_node', id, label, shape: 'text', ...edit.look, x: Math.round(at.x), y: Math.round(at.y) })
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
    const part = wanted === 'note' && (noted || group?.note) ? 'note' : 'name'
    /** 비울 수 없는 것은 비운 채로 끝내면 원래대로 둔다. */
    const start = (now: string, command: (text: string) => Command | false, hint: Session['hint'] = 'naming') =>
      open(
        {
          id,
          part,
          hint,
          base: () => sync.doc,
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
      if (part === 'note') start(group.note!, (note) => ({ type: 'update_group', id, note: note || null }))
      else start(group.label, (label) => label !== '' && { type: 'update_group', id, label })
    } else if (edge) start(edge.label ?? '', (label) => ({ type: 'update_edge', id, label: label || null }))
    else if (!node) return
    else if (part === 'note') start(node.note ?? '', (note) => ({ type: 'update_node', id, note: note || null }))
    else if (node.shape === 'text') start(node.label, (label) => (label ? { type: 'update_node', id, label } : { type: 'remove', id }), 'writing')
    else start(node.label, (label) => (label !== '' || !node.set) && { type: 'update_node', id, label }, noted ? 'typing' : 'naming')
  }

  return { close, drawText, place, redraw }
}
