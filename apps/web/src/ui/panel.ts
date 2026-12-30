import { kindOf as kindOfShape, lookKeys, paletteOf, scalesFor, shadeOf, themeOf, type Command, type Edge, type Group, type Look, type Node, type Scale, type ShapeName } from '@chatdraw/core'
import type { View } from '../canvas/view.ts'
import type { Editor } from '../editor/editor.ts'
import { around, lookOf, zoneOf } from '../editor/shapes.ts'
import { $ } from '../shared/dom.ts'
import { glyph } from '../shared/glyphs.ts'
import type { SyncClient } from '../shared/sync.ts'

type Value = string | number
type Key = keyof Look

/** Available values and their names (i18n keys). An empty string means the color of the theme. */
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
    ['', 'noLine'],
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
const isColor = (key: Key) => key === 'stroke' || key === 'fill'

/** The styling bar near the selection. With a shape selected it changes that shape, and with a drawing tool, the next shape. */
export function setupPanel(edit: Editor, view: View, sync: SyncClient) {
  const panel = $('#panel')
  const menus = [...panel.querySelectorAll('details')]
  for (const button of panel.querySelectorAll<HTMLElement>('[data-glyph]')) button.innerHTML = button.dataset['glyph'] ? glyph(button.dataset['glyph']) : '<i></i>'
  /** Closes the open list. Returns false if none was open. */
  const close = () => {
    const open = menus.filter((m) => m.open)
    for (const m of open) m.open = false
    return open.length > 0
  }
  addEventListener('pointerdown', (e) => !panel.contains(e.target as globalThis.Node) && close(), true)
  const opacity = $<HTMLInputElement>('#opacity')
  const custom = new Map<Key, HTMLInputElement>()
  let sliding = false

  const target = (id: string) => (zoneOf(id) ? { type: 'set_zone', id: zoneOf(id)! } : { type: sync.doc.edges[id] ? 'update_edge' : sync.doc.groups[id] ? 'update_group' : 'update_node', id })
  const kindOf = (item: Parameters<typeof kindOfShape>[0]) => (item.id && sync.doc.groups[item.id] ? (sync.doc.groups[item.id]!.around ? 'outline' : 'group') : kindOfShape(item))
  /** Everything selected that has a look. A section shows only its title. */
  const styled = () => {
    const { nodes, edges, groups, zones } = edit.picked
    return [...nodes, ...edges, ...groups.filter((g) => !g.template), ...zones]
  }
  const commandsFor = (key: Key, value: Value | null): Command[] => {
    return styled()
      .filter((item) => has(kindOf(item), key))
      .map(({ id }) => ({ ...target(id), [key]: value }) as Command)
  }
  const preview = (key: Key, value: Value) => {
    sliding = true
    const commands = commandsFor(key, value)
    if (commands.length) edit.show(...commands)
  }
  const apply = (key: Key, value: Value) => {
    sliding = false
    const { [key]: _old, ...rest } = edit.look
    // A relation belongs to those two tables and the look of a group to that group, so they do not carry over to what is drawn next.
    if (key !== 'relation' && !edit.picked.groups.length) edit.look = value === '' ? rest : { ...rest, [key]: value }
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
  const scale = $('#scale')
  for (const button of scale.querySelectorAll<HTMLElement>('button'))
    button.onclick = () => edit.run(...edit.picked.nodes.map(({ id }): Command => ({ type: 'update_node', id, scale: button.dataset['scale'] as Scale | 'normal' })))
  const shapes = $('#shape')
  for (const button of shapes.querySelectorAll<HTMLElement>('button'))
    button.onclick = () => edit.run(...edit.picked.nodes.map(({ id }): Command => ({ type: 'update_node', id, shape: button.dataset['shape'] as ShapeName })))
  opacity.oninput = () => {
    $('#opacity-value').textContent = opacity.value
    preview('opacity', Number(opacity.value))
  }
  opacity.onchange = () => apply('opacity', Number(opacity.value))

  function render() {
    const { nodes, edges, groups, zones } = edit.picked
    const drawing = edit.tool !== 'select' && edit.tool !== 'hand' && edit.tool !== 'eraser'
    const looks = drawing ? ([edit.tool === 'arrow' ? 'edge' : edit.tool === 'text' ? 'text' : 'shape'] as const) : styled().map(kindOf)
    const kinds = drawing ? [edit.tool === 'arrow' ? 'edge' : 'node'] : [nodes.length && 'node', edges.length && 'edge', groups.length && 'group', zones.length && 'zone'].filter(Boolean)
    // Hides while typing or dragging, to stay out of the way.
    panel.hidden = !kinds.length || edit.typing || Boolean(edit.doing)
    if (panel.hidden || sliding) return
    for (const section of panel.querySelectorAll<HTMLElement>('[data-for]')) {
      section.hidden = (drawing && 'picked' in section.dataset) || !section.dataset['for']!.split(' ').some((kind) => kinds.includes(kind))
    }
    for (const key of Object.keys(choices) as Key[]) $(`[data-look="${key}"]`).closest('section')!.hidden = !looks.some((kind) => has(kind, key))
    // Only the sizes that work for everything selected
    const fitting = nodes.map((n) => scalesFor(sync.doc, n))
    if (!fitting[0]?.length || fitting.some((s) => !s.length)) scale.hidden = true
    for (const button of scale.querySelectorAll<HTMLElement>('button')) {
      const size = button.dataset['scale'] as Scale | 'normal'
      button.hidden = size !== 'normal' && fitting.some((s) => !s.includes(size))
      button.setAttribute('aria-pressed', String(nodes.every((n) => (n.scale ?? 'normal') === size)))
    }
    // Text, tables and the circles of a Venn diagram keep their shape.
    if (nodes.some((n) => n.shape === 'text' || n.columns || n.set)) shapes.hidden = true
    for (const button of shapes.querySelectorAll<HTMLElement>('button')) button.setAttribute('aria-pressed', String(nodes.every((n) => (n.shape ?? 'rect') === button.dataset['shape'])))
    for (const menu of menus) menu.hidden = [...menu.querySelectorAll('section')].every((s) => s.hidden)
    const { doc } = sync
    const theme = themeOf(doc.meta.theme)
    const groupsOnly = !drawing && looks.every((kind) => kind === 'group')
    const items: (Node | Edge | Group | Look)[] = drawing ? [edit.look] : styled()
    const valueOf = (item: Node | Edge | Group | Look, key: Key): Value =>
      (item as Look)[key] ??
      ('id' in item && zoneOf(item.id) && key === 'fill' ? 'none' : undefined) ??
      {
        stroke: '',
        fill: '',
        weight: 1,
        line: groupsOnly ? '' : 'dashed' in item && item.dashed ? 'dashed' : 'solid',
        rough: theme.stroke.rough,
        corners: theme.stroke.radius || ('id' in item && zoneOf(item.id)) ? 'round' : 'sharp',
        opacity: 100,
        size: 20,
        heads: 'end',
        relation: '',
      }[key]
    // Only a group can be without a line.
    $('[data-look="line"] [data-value=""]').hidden = !groupsOnly
    /** If several things are selected with different values, nothing is marked as chosen. */
    const shared = (key: Key) => {
      const among = drawing ? items : items.filter((item) => has(kindOf(item as Node), key))
      const values = new Set(among.map((item) => valueOf(item, key)))
      return values.size === 1 ? [...values][0] : undefined
    }
    const { strokes, fills } = paletteOf(theme)
    const colorOf = (key: Key, value: Value) =>
      (key === 'stroke' ? (strokes[value] ?? (value || theme.color.ink)) : value === 'none' ? '' : (fills[value] ?? (value || (groupsOnly ? shadeOf(theme, 1) : theme.color.surface)))) as string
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
      // The color of the line is in the list with the rest about lines, so only the background shows in the bar.
      if (key !== 'fill') continue
      const dot = $('[data-swatch="fill"] i')
      dot.style.background = now === undefined ? '' : colorOf(key, now)
      dot.dataset['value'] = now === undefined ? 'mixed' : String(now)
    }
    // An arrow between tables has a relation instead of arrowheads.
    const related = !drawing && edges.length > 0 && edges.every((e) => e.relation)
    $('[data-look="relation"]').closest('section')!.hidden = !related
    if (related) $('[data-look="heads"]').closest('section')!.hidden = true
    // A circle has no corners.
    if (drawing ? edit.tool === 'ellipse' || edit.tool === 'pill' : !zones.length && nodes.every((n) => n.shape === 'ellipse' || n.shape === 'pill' || n.shape === 'text'))
      $('[data-look="corners"]').closest('section')!.hidden = true
    const alpha = shared('opacity')
    opacity.value = String(alpha ?? 100)
    $('#opacity-value').textContent = alpha === undefined ? '–' : String(alpha)
    for (const action of ['label', 'icon'] as const)
      $<HTMLButtonElement>(`#panel [data-action="${action}"]`).disabled = !edit.selected || (action === 'icon' && (nodes[0]?.shape === 'text' || nodes[0]?.set !== undefined))
    $('#panel [data-action="emphasis"]').setAttribute('aria-pressed', String([...nodes, ...edges, ...groups].every((i) => i.emphasis)))
  }

  /** Goes right above the selection, or below if there is no room. With a drawing tool it goes below the toolbar. */
  function place() {
    if (panel.hidden) return
    const { w, h } = view.size
    const [width, height] = [panel.offsetWidth, panel.offsetHeight]
    const boxes = view.scene.shapes.filter((s) => s.kind !== 'area' && edit.selection.has(s.id)).map((s) => s.bounds)
    let [x, y] = [w / 2, 92]
    if (boxes.length) {
      const b = around(boxes)
      const [from, to] = [view.toScreen(b.x, b.y), view.toScreen(b.x + b.w, b.y + b.h)]
      // The rotation handle is above, and the connection points are below.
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
      const [from] = styled()
      // Unset values must be copied too for the look to be identical.
      if (from) copied = { ...(Object.fromEntries(lookKeys[kindOf(from)].map((key) => [key, null])) as Look), ...lookOf(from) }
    },
    pasteLook() {
      if (!copied) return
      const commands = styled().map(({ id }) => ({ ...target(id), ...copied }) as Command)
      if (commands.length) edit.run(...commands)
    },
  }
}
