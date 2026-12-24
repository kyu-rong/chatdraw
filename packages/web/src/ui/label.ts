import { TEXT_PAD, boxOf, fills, isDark, strokes, templateIn, themeOf, titleOf, visible, zoneAt, type Command, type Node } from '@any-draw/core'
import type { View } from '../canvas/view.ts'
import type { Editor } from '../editor/editor.ts'
import { lookOf, presetOf, zoneOf } from '../editor/shapes.ts'
import { $ } from '../shared/dom.ts'
import { t } from '../shared/i18n.ts'
import type { SyncClient } from '../shared/sync.ts'

const nameAndNote = (text: string) => {
  const [name = '', ...rest] = text.split('\n').map((line) => line.trim())
  return { label: name.slice(0, 80), note: rest.filter(Boolean).join(' ').slice(0, 80) || null }
}

const centerOf = (n: Node) => {
  const b = boxOf(n)
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 }
}

/**
 * 캔버스 위에 뜨는 글자 입력창. 한글 조합 입력을 브라우저에 맡기기 위해 실제 input을 띄운다.
 * changed는 입력창이 열리거나 닫혀 안내를 다시 보여 줘야 할 때 부른다.
 */
export function setupLabel(edit: Editor, view: View, sync: SyncClient, changed: () => void) {
  const overlay = $('#overlay')
  const label = $<HTMLTextAreaElement>('#label')
  let commitLabel: ((text: string) => void) | undefined
  /** 박스의 이름은 첫 줄에, 설명은 그 아래 줄에 쓴다. */
  function openLabel(at: { x: number; y: number }, value: string, commit: (text: string) => void, size?: { w: number; h: number }) {
    closeLabel(true)
    const p = view.toScreen(at.x, at.y)
    const { zoom } = view.camera
    const [width, height] = size ? [Math.min(340, Math.max(150, size.w * zoom)), Math.min(110, Math.max(56, size.h * zoom))] : [160, 30]
    label.hidden = false
    edit.typing = true
    label.className = 'floating'
    label.maxLength = 161
    label.style.cssText = ''
    label.placeholder = size ? t().nameHint : ''
    Object.assign(label.style, { left: `${p.x - width / 2}px`, top: `${p.y - height / 2}px`, width: `${width}px`, height: `${height}px`, fontSize: `${Math.min(18, Math.max(13, 14 * zoom))}px` })
    label.value = value
    commitLabel = commit
    changed()
    // 포인터 이벤트가 끝나며 캔버스로 포커스가 돌아가는 것을 피한다.
    setTimeout(() => (label.focus(), label.select()))
  }
  /** 테두리 없는 글자는 캔버스에 놓일 모습 그대로 왼쪽 위에서부터 쓴다. Enter는 줄을 바꾼다. */
  function openText(at: { x: number; y: number }, item: Pick<Node, 'size' | 'stroke' | 'w'>, value: string, commit: (text: string) => void) {
    openLabel(at, value, commit)
    const p = view.toScreen(at.x, at.y)
    const { zoom } = view.camera
    const { font, color } = themeOf(sync.doc.meta.theme)
    const size = item.size ?? 20
    label.className = 'floating bare free'
    label.maxLength = 5000
    Object.assign(label.style, {
      left: `${p.x}px`,
      top: `${p.y}px`,
      width: item.w ? `${item.w * zoom}px` : '',
      height: '',
      padding: `${TEXT_PAD * zoom}px`,
      whiteSpace: item.w ? 'pre-wrap' : 'pre',
      lineHeight: `${size * 1.3 * zoom}px`,
      fontSize: `${(size / font.advance) * zoom}px`,
      fontFamily: font.family,
      color: item.stroke ? (strokes[item.stroke] ?? item.stroke) : color.ink,
    })
    changed()
  }
  /** 도형 위에 바로 쓰는 것처럼 보이도록 입력창의 테두리와 배경을 없앤다. */
  const seeThrough = (fill = '#ffffff') => {
    label.classList.add('bare')
    const hex = fills[fill] ?? fill
    label.style.color = hex !== 'none' && isDark(hex) ? '#fff' : ''
  }
  function closeLabel(save: boolean) {
    const commit = commitLabel
    commitLabel = undefined
    if (!commit) return
    label.hidden = true
    edit.typing = false
    view.show(sync.doc)
    if (save) commit(label.value.trim())
    changed()
    overlay.focus()
  }
  label.onblur = () => closeLabel(true)
  label.onkeydown = (e) => {
    e.stopPropagation()
    if (e.isComposing) return
    const free = label.classList.contains('free')
    const done = e.key === 'Escape' || (e.key === 'Enter' && (free ? e.metaKey || e.ctrlKey : !e.shiftKey))
    if (!done) return
    e.preventDefault()
    closeLabel(true)
  }

  edit.onDraw = (at, shape, { from, keepEmpty }) => {
    const id = crypto.randomUUID()
    const source = from ? sync.doc.nodes[from] : undefined
    const box = presetOf(shape, at)
    const draw = (label: string, note: string | null): Command => ({ type: 'draw_node', id, label, ...(note && { note }), shape, ...(source ? lookOf(source) : edit.look), ...box })
    openLabel(
      at,
      '',
      (text) => {
        const { label: name, note } = nameAndNote(text)
        if (!name && !keepEmpty) return
        edit.run(draw(name, note), ...(from && sync.doc.nodes[from] ? [{ type: 'connect', id: crypto.randomUUID(), from, to: id } as Command] : []))
        edit.select(id)
      },
      box,
    )
    // 이름을 쓰는 동안에도 어떤 도형이 생길지 보이게 한다.
    edit.show(draw('', null))
    seeThrough((source ?? edit.look).fill)
  }

  const drawText = (at: { x: number; y: number }, label: string) => {
    const id = crypto.randomUUID()
    edit.run({ type: 'draw_node', id, label, shape: 'text', ...edit.look, x: Math.round(at.x), y: Math.round(at.y) })
    edit.select(id)
  }
  edit.onText = (at) => openText(at, edit.look, '', (text) => text && drawText(at, text))

  edit.onEdit = (id) => {
    const node = visible(sync.doc).nodes[id] && !sync.doc.groups[id] ? visible(sync.doc).nodes[id] : undefined
    if (node?.shape === 'text') {
      // ponytail: 돌린 글자도 고치는 동안에는 반듯하게 보여 준다.
      openText(node, node, node.label, (text) => {
        if (!text) edit.run({ type: 'remove', id })
        else if (text !== node.label) edit.run({ type: 'update_node', id, label: text })
      })
      edit.show({ type: 'update_node', id, label: '' })
      return
    }
    if (node?.set) {
      const { x, y, w, h } = titleOf(node)
      openLabel({ x: x + w / 2, y: y + h / 2 }, node.label, (text) => {
        const { label: name } = nameAndNote(text)
        if (name && name !== node.label) edit.run({ type: 'update_node', id, label: name })
      })
      return
    }
    if (node) {
      openLabel(
        centerOf(node),
        [node.label, node.note].filter(Boolean).join('\n'),
        (text) => {
          const next = nameAndNote(text)
          if (next.label !== node.label || next.note !== (node.note ?? null)) edit.run({ type: 'update_node', id, ...next })
        },
        boxOf(node),
      )
      edit.show({ type: 'update_node', id, label: '', note: null, icon: null })
      seeThrough(node.fill)
      return
    }
    const zone = zoneOf(id)
    const area = zone && view.scene.shapes.find((s) => s.id === id)?.bounds
    if (area) {
      const at = zoneAt(zone)
      const now = sync.doc.zones[zone]?.title ?? templateIn(sync.doc, at.section).zones.find((z) => z.id === at.zone)!.title[sync.doc.meta.lang]
      openLabel({ x: area.x + 14 + 80 / view.camera.zoom, y: area.y + 17 }, now, (text) => {
        const { label: title } = nameAndNote(text)
        if (title && title !== now) edit.run({ type: 'set_zone', id: zone, title })
      })
      return
    }
    const group = sync.doc.groups[id]
    const box = view.scene.shapes.find((s) => s.kind === 'group' && s.id === id)?.bounds
    if (group && box) {
      openLabel(group.folded ? { x: box.x + box.w / 2, y: box.y + box.h / 2 } : { x: box.x + 14 + 80 / view.camera.zoom, y: box.y + 20 }, group.label, (text) => {
        const { label: name } = nameAndNote(text)
        if (name && name !== group.label) edit.run({ type: 'update_group', id, label: name })
      })
      return
    }
    const edge = sync.doc.edges[id]
    const bounds = view.scene.shapes.find((s) => s.kind === 'edge' && s.id === id)?.bounds
    if (!edge || !bounds) return
    openLabel({ x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 }, edge.label ?? '', (text) => {
      const { label: name } = nameAndNote(text)
      if (name !== (edge.label ?? '')) edit.run({ type: 'update_edge', id, label: name || null })
    })
  }

  return { close: closeLabel, drawText }
}
