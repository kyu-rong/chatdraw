import { fills, kindOf, lookKeys, strokes, themeOf, type Command, type Edge, type Look, type Node } from '@any-draw/core'
import type { Editor } from '../editor/editor.ts'
import { lookOf, zoneOf } from '../editor/shapes.ts'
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

/** 왼쪽의 꾸미기 패널. 도형을 고르면 그 도형을, 그리기 도구를 고르면 다음에 그릴 도형을 바꾼다. */
export function setupPanel(edit: Editor, sync: SyncClient) {
  const panel = $('#panel')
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
    edit.look = value === '' ? rest : { ...rest, [key]: value }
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
    // 옆 패널이 고치는 글자를 가리지 않게 한다.
    panel.hidden = !kinds.length || edit.typing
    if (panel.hidden || sliding) return
    for (const section of panel.querySelectorAll<HTMLElement>('[data-for]')) {
      section.hidden = (drawing && 'picked' in section.dataset) || !section.dataset['for']!.split(' ').some((kind) => kinds.includes(kind))
    }
    for (const key of Object.keys(choices) as Key[]) $(`[data-look="${key}"]`).closest('section')!.hidden = !looks.some((kind) => has(kind, key))
    const { doc } = sync
    const theme = themeOf(doc.meta.theme)
    const items: (Node | Edge | Look)[] = drawing ? [edit.look] : [...nodes, ...edges, ...zones]
    const valueOf = (item: Node | Edge | Look, key: Key): Value =>
      (item as Look)[key] ??
      ('id' in item && zoneOf(item.id) && key === 'fill' ? 'none' : undefined) ??
      { stroke: '', fill: '', weight: 1, line: 'dashed' in item && item.dashed ? 'dashed' : 'solid', rough: theme.id === 'sketch' ? 1 : 0, corners: 'round', opacity: 100, size: 20, heads: 'end' }[key]
    /** 여럿을 골랐는데 값이 서로 다르면 아무것도 누른 것으로 표시하지 않는다. */
    const shared = (key: Key) => {
      const among = drawing ? items : items.filter((item) => has(kindOf(item as Node), key))
      const values = new Set(among.map((item) => valueOf(item, key)))
      return values.size === 1 ? [...values][0] : undefined
    }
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
    }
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

  let copied: Look | undefined
  return {
    render,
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
