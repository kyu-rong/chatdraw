import { kindOf, lookKeys, paletteOf, themeOf, type Command, type Edge, type Look, type Node } from '@any-draw/core'
import type { View } from '../canvas/view.ts'
import type { Editor } from '../editor/editor.ts'
import { around, lookOf, zoneOf } from '../editor/shapes.ts'
import { $ } from '../shared/dom.ts'
import { glyph } from '../shared/glyphs.ts'
import type { SyncClient } from '../shared/sync.ts'

type Value = string | number
type Key = keyof Look

/** 고를 수 있는 값과 그 이름(i18n 열쇠). 빈 문자열은 테마의 색을 그대로 쓴다는 뜻이다. */
const choices: Partial<Record<Key, [Value, string][]>> = {
  stroke: [
    ['', 'inkColor'],
    ['red', 'red'],
    ['green', 'green'],
    ['blue', 'blue'],
    ['orange', 'orange'],
  ],
  fill: [
    ['none', 'noFill'],
    ['', 'paper'],
    ['red', 'red'],
    ['green', 'green'],
    ['blue', 'blue'],
    ['yellow', 'yellow'],
  ],
  weight: [
    [1, 'thin'],
    [2, 'medium'],
    [3, 'bold'],
  ],
  line: [
    ['solid', 'solid'],
    ['dashed', 'dashed'],
    ['dotted', 'dotted'],
  ],
  rough: [
    [0, 'neat'],
    [1, 'loose'],
    [2, 'messy'],
  ],
  corners: [
    ['sharp', 'sharp'],
    ['round', 'round'],
  ],
  heads: [
    ['none', 'noHead'],
    ['end', 'endHead'],
    ['both', 'bothHeads'],
  ],
  relation: [
    ['1:1', 'oneToOne'],
    ['1:N', 'oneToMany'],
    ['N:M', 'manyToMany'],
  ],
  size: [
    [14, 'small'],
    [20, 'normal'],
    [28, 'large'],
    [36, 'huge'],
  ],
}
const has = (kind: keyof typeof lookKeys, key: Key) => (lookKeys[kind] as Key[]).includes(key)
const target = (id: string) => (zoneOf(id) ? { type: 'set_zone', id: zoneOf(id)! } : { type: 'style', id })
const isColor = (key: Key) => key === 'stroke' || key === 'fill'

/** 고른 것 가까이에 뜨는 꾸미기 막대. 도형을 고르면 그 도형을, 그리기 도구를 고르면 다음에 그릴 도형을 바꾼다. */
export function setupPanel(edit: Editor, view: View, sync: SyncClient) {
  const panel = $('#panel')
  const menus = [...panel.querySelectorAll('details')]
  for (const button of panel.querySelectorAll<HTMLElement>('[data-glyph]')) button.innerHTML = button.dataset['glyph'] ? glyph(button.dataset['glyph']) : '<i></i>'
  /** 열린 목록을 닫는다. 열린 것이 없었으면 false이다. */
  const close = () => {
    const open = menus.filter((m) => m.open)
    for (const m of open) m.open = false
    return open.length > 0
  }
  addEventListener('pointerdown', (e) => !panel.contains(e.target as globalThis.Node) && close(), true)
  const opacity = $<HTMLInputElement>('#opacity')
  const custom = new Map<Key, HTMLInputElement>()
  let sliding = false

  const commandsFor = (key: Key, value: Value | null): Command[] => {
    const { nodes, edges, zones } = edit.picked
    return [...nodes, ...edges, ...zones].filter((item) => has(kindOf(item), key)).map(({ id }) => ({ ...target(id), [key]: value }) as Command)
  }
  const preview = (key: Key, value: Value) => {
    sliding = true
    const commands = commandsFor(key, value)
    if (commands.length) edit.show(...commands)
  }
  const apply = (key: Key, value: Value) => {
    sliding = false
    const { [key]: _old, ...rest } = edit.look
    // 관계는 그 두 테이블의 일이므로 다음에 그릴 선에 이어 쓰지 않는다.
    if (key !== 'relation') edit.look = value === '' ? rest : { ...rest, [key]: value }
    const commands = commandsFor(key, value === '' ? null : value)
    if (commands.length) edit.run(...commands)
    render()
  }

  for (const [key, options] of Object.entries(choices) as [Key, [Value, string][]][]) {
    const row = $(`[data-look="${key}"]`)
    for (const [value, name] of options) {
      const button = document.createElement('button')
      Object.assign(button.dataset, { value: String(value), tLabel: name, compact: '' })
      if (isColor(key)) button.className = 'swatch'
      else button.innerHTML = glyph(name)
      button.onclick = () => apply(key, value)
      row.append(button)
    }
    if (!isColor(key)) continue
    const input = document.createElement('input')
    input.type = 'color'
    Object.assign(input.dataset, { tLabel: 'customColor', compact: '' })
    input.oninput = () => preview(key, input.value)
    input.onchange = () => apply(key, input.value)
    custom.set(key, input)
    row.append(input)
  }
  opacity.oninput = () => {
    $('#opacity-value').textContent = opacity.value
    preview('opacity', Number(opacity.value))
  }
  opacity.onchange = () => apply('opacity', Number(opacity.value))

  function render() {
    const { nodes, edges, groups, zones } = edit.picked
    const drawing = edit.tool !== 'select' && edit.tool !== 'hand' && edit.tool !== 'eraser'
    const looks = drawing ? ([edit.tool === 'arrow' ? 'edge' : edit.tool === 'text' ? 'text' : 'shape'] as const) : [...nodes, ...edges, ...zones].map(kindOf)
    const kinds = drawing ? [edit.tool === 'arrow' ? 'edge' : 'node'] : [nodes.length && 'node', edges.length && 'edge', groups.length && 'group', zones.length && 'zone'].filter(Boolean)
    // 글자를 쓰거나 끌어 옮기는 동안에는 방해되지 않게 숨는다.
    panel.hidden = !kinds.length || edit.typing || Boolean(edit.doing)
    if (panel.hidden || sliding) return
    for (const section of panel.querySelectorAll<HTMLElement>('[data-for]')) {
      section.hidden = (drawing && 'picked' in section.dataset) || !section.dataset['for']!.split(' ').some((kind) => kinds.includes(kind))
    }
    for (const key of Object.keys(choices) as Key[]) $(`[data-look="${key}"]`).closest('section')!.hidden = !looks.some((kind) => has(kind, key))
    for (const menu of menus) menu.hidden = [...menu.querySelectorAll('section')].every((s) => s.hidden)
    const { doc } = sync
    const theme = themeOf(doc.meta.theme)
    const items: (Node | Edge | Look)[] = drawing ? [edit.look] : [...nodes, ...edges, ...zones]
    const valueOf = (item: Node | Edge | Look, key: Key): Value =>
      (item as Look)[key] ??
      ('id' in item && zoneOf(item.id) && key === 'fill' ? 'none' : undefined) ??
      {
        stroke: '',
        fill: '',
        weight: 1,
        line: 'dashed' in item && item.dashed ? 'dashed' : 'solid',
        rough: theme.stroke.rough,
        corners: theme.stroke.radius || ('id' in item && zoneOf(item.id)) ? 'round' : 'sharp',
        opacity: 100,
        size: 20,
        heads: 'end',
        relation: '',
      }[key]
    /** 여럿을 골랐는데 값이 서로 다르면 아무것도 누른 것으로 표시하지 않는다. */
    const shared = (key: Key) => {
      const among = drawing ? items : items.filter((item) => has(kindOf(item as Node), key))
      const values = new Set(among.map((item) => valueOf(item, key)))
      return values.size === 1 ? [...values][0] : undefined
    }
    const { strokes, fills } = paletteOf(theme)
    const colorOf = (key: Key, value: Value) => (key === 'stroke' ? (strokes[value] ?? (value || theme.color.ink)) : value === 'none' ? '' : (fills[value] ?? (value || theme.color.surface))) as string
    for (const key of Object.keys(choices) as Key[]) {
      const now = shared(key)
      const row = $(`[data-look="${key}"]`)
      let listed = false
      for (const button of row.querySelectorAll('button')) {
        const { value } = button.dataset
        const on = now !== undefined && String(now) === value
        listed ||= on
        button.setAttribute('aria-pressed', String(on))
        if (isColor(key)) button.style.setProperty('--color', colorOf(key, value!))
      }
      const input = custom.get(key)
      if (!input) continue
      input.classList.toggle('on', now !== undefined && !listed)
      if (now !== undefined) input.value = colorOf(key, now) || '#ffffff'
      const dot = $(`[data-swatch="${key}"] i`)
      dot.style.background = now === undefined ? '' : colorOf(key, now)
      dot.dataset['value'] = now === undefined ? 'mixed' : String(now)
    }
    // 테이블 사이의 선은 화살촉 대신 관계를 고른다.
    const related = !drawing && edges.length > 0 && edges.every((e) => e.relation)
    $('[data-look="relation"]').closest('section')!.hidden = !related
    if (related) $('[data-look="heads"]').closest('section')!.hidden = true
    // 원에는 모서리가 없다.
    if (drawing ? edit.tool === 'ellipse' || edit.tool === 'pill' : !zones.length && nodes.every((n) => n.shape === 'ellipse' || n.shape === 'pill' || n.shape === 'text'))
      $('[data-look="corners"]').closest('section')!.hidden = true
    const alpha = shared('opacity')
    opacity.value = String(alpha ?? 100)
    $('#opacity-value').textContent = alpha === undefined ? '–' : String(alpha)
    for (const action of ['label', 'icon'] as const)
      $<HTMLButtonElement>(`#panel [data-action="${action}"]`).disabled = !edit.selected || (action === 'icon' && (nodes[0]?.shape === 'text' || nodes[0]?.set !== undefined))
    $('#panel [data-action="emphasis"]').setAttribute('aria-pressed', String([...nodes, ...edges].every((i) => i.emphasis)))
  }

  /** 고른 것의 바로 위에 두고, 자리가 없으면 아래에 둔다. 그리기 도구를 골랐을 때는 도구 막대 아래에 둔다. */
  function place() {
    if (panel.hidden) return
    const { w, h } = view.size
    const [width, height] = [panel.offsetWidth, panel.offsetHeight]
    const boxes = view.scene.shapes.filter((s) => s.kind !== 'area' && edit.selection.has(s.id)).map((s) => s.bounds)
    let [x, y] = [w / 2, 92]
    if (boxes.length) {
      const b = around(boxes)
      const [from, to] = [view.toScreen(b.x, b.y), view.toScreen(b.x + b.w, b.y + b.h)]
      // 위에는 회전 손잡이, 아래에는 연결점이 있다.
      const [above, below] = edit.picked.nodes.length === 1 ? [46, 30] : [18, 18]
      x = (from.x + to.x) / 2
      y = from.y - above - height
      if (y < 88) y = to.y + below
      if (y + height > h - 60) y = Math.max(88, Math.min(from.y + 12, h - 60 - height))
    }
    panel.style.left = `${Math.max(12, Math.min(x - width / 2, w - width - 12))}px`
    panel.style.top = `${y}px`
    panel.classList.toggle('up', y > h / 2)
  }

  let copied: Look | undefined
  return {
    render() {
      render()
      place()
    },
    place,
    close,
    copyLook() {
      const from = edit.picked.nodes[0] ?? edit.picked.edges[0] ?? edit.picked.zones[0]
      // 정하지 않은 것도 함께 옮겨야 똑같은 모양이 된다.
      if (from) copied = { ...(Object.fromEntries(lookKeys[kindOf(from)].map((key) => [key, null])) as Look), ...lookOf(from) }
    },
    pasteLook() {
      if (!copied) return
      const { nodes, edges, zones } = edit.picked
      const commands = [...nodes, ...edges, ...zones].map(({ id }) => ({ ...target(id), ...copied }) as Command)
      if (commands.length) edit.run(...commands)
    },
  }
}
