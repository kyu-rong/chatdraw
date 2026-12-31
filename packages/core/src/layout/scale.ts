import { endOf, groupBoxes } from '../geometry/boxes.ts'
import { autoSized, widthFor } from '../geometry/fit.ts'
import { boxOf, sizeOf, type Box } from '../geometry/geometry.ts'
import { NODE_W, type Doc, type Node, type Scale } from '../model/model.ts'
import { DOWN_GAP, MARGIN, withPositions, withWidth, type Point } from './spacing.ts'

/**
 * Boxes that stand out by their size. Every layout method works with boxes of the usual size. After that, these boxes
 * grow in place and everything around them steps back, so gaps and alignment stay as they were.
 */

/** The box in the usual size */
export const unscaled = (node: Node): Node => {
  if (!node.scale) return node
  const { scale: _scale, w: _w, h: _h, ...rest } = node
  return rest
}

const middle = ({ x, y, w, h }: Box) => ({ x: x + w / 2, y: y + h / 2 })

/** What moves as one when something in `home` needs room: each box beside it, and each group beside it with all that is inside. */
export function unitsBeside(doc: Doc, home: string | undefined, self: string): { id: string; box: Box; nodes: Node[]; grouped: boolean }[] {
  const around = new Set<string | undefined>([undefined])
  for (let g = home; g; g = doc.groups[g]?.parent) around.add(g)
  const boxes = groupBoxes(doc)
  const units = new Map<string, { id: string; box: Box; nodes: Node[]; grouped: boolean }>()
  for (const n of Object.values(doc.nodes)) {
    let unit: string | undefined
    for (let g = n.group; !around.has(g); g = doc.groups[g!]?.parent) unit = g
    if (n.id === self || unit === self) continue
    const key = unit ?? n.id
    const known = units.get(key)
    if (known) known.nodes.push(n)
    else units.set(key, { id: key, box: unit ? boxes.get(unit)! : boxOf(n), nodes: [n], grouped: unit !== undefined })
  }
  return [...units.values()]
}

/** Moves boxes away from the border of a group that stands out. The layout by cells leaves no room between them. */
export function clearGroups(doc: Doc): Doc {
  if (Object.values(doc.nodes).some((n) => n.pinned)) return doc
  for (const { id, emphasis } of Object.values(doc.groups)) {
    const box = emphasis && groupBoxes(doc).get(id)
    if (!box) continue
    const units = unitsBeside(doc, doc.groups[id]!.parent, id)
    const c = middle(box)
    let [back, ahead] = [0, 0]
    for (const { box: b } of units) {
      if (b.x >= box.x + box.w || b.x + b.w <= box.x) continue
      if (middle(b).y < c.y) back = Math.max(back, b.y + b.h + MARGIN * 2 - box.y)
      else ahead = Math.max(ahead, box.y + box.h + MARGIN * 2 - b.y)
    }
    if (back || ahead) doc = withPositions(doc, new Map(units.flatMap(({ box: b, nodes }) => nodes.map((n) => [n.id, { x: n.x, y: n.y + (middle(b).y < c.y ? -back : ahead) }] as const))))
  }
  return doc
}

export function rescale(doc: Doc, id: string, scale: Scale | undefined): Doc {
  const node = doc.nodes[id]!
  const plain = unscaled(node)
  const next: Node = scale ? { ...plain, scale } : plain
  return scale === 'wide' ? stretch(doc, node, next) : grow(doc, node, withWidth(next, autoSized(next) ? widthFor(next) : sizeOf(next).w))
}

/** Grows from the center. What is on each side moves away by as much as that side grew. */
function grow(doc: Doc, node: Node, next: Node): Doc {
  const [was, now] = [sizeOf(node), sizeOf(next)]
  const [dx, dy] = [Math.round((now.w - was.w) / 2), Math.round((now.h - was.h) / 2)]
  const c = middle(boxOf(node))
  const away = (by: number, from: number, reach: number) => (Math.abs(from) < reach / 2 ? 0 : Math.sign(from) * Math.max(0, by))
  const at = new Map<string, Point>([[node.id, { x: node.x - dx, y: node.y - dy }]])
  for (const { box, nodes } of unitsBeside(doc, node.group, node.id)) {
    const m = middle(box)
    for (const n of nodes) at.set(n.id, { x: n.x + away(dx, m.x - c.x, was.w), y: n.y + away(dy, m.y - c.y, was.h) })
  }
  return withPositions({ ...doc, nodes: { ...doc.nodes, [node.id]: next } }, at)
}

/**
 * Makes a bar as long as the row of boxes it is connected to, or as tall as the column if they are beside it.
 * What is in its way moves back with everything beyond it.
 */
function stretch(doc: Doc, node: Node, next: Node): Doc {
  const c = middle(boxOf(node))
  const ends = new Set(Object.values(doc.edges).flatMap((e) => (e.from === node.id ? [e.to] : e.to === node.id ? [e.from] : [])))
  const linked = [...ends].flatMap((id) => (id === node.id ? [] : (endOf(doc, id) ?? [])))
  const rows = (
    [
      ['x', 'w', 'y', 'h'],
      ['y', 'h', 'x', 'w'],
    ] as const
  ).flatMap(([along, length, across, depth]) =>
    [-1, 1].map((sign) => {
      const beside = linked.filter((n) => sign * (middle(boxOf(n))[across] - c[across]) >= (boxOf(n)[depth] + sizeOf(node)[depth]) / 2)
      // A group is a row of its own.
      const boxes = beside.map(boxOf)
      const from = Math.min(...boxes.map((b) => b[along]))
      return { along, length, across, depth, count: new Set(boxes.map((b) => b[along])).size + beside.filter((n) => n.frame).length, from, to: Math.max(...boxes.map((b) => b[along] + b[length])) }
    }),
  )
  const row = rows.reduce((a, b) => (b.count > a.count ? b : a))
  if (row.count < 2) return grow(doc, node, { ...next, w: NODE_W * 2 })
  const { along, length, across, depth, from, to } = row
  const usual = sizeOf(next)
  const size = { ...usual, [length]: Math.max(usual[length], to - from) }
  const bar = { [along]: Math.round((from + to - size[length]) / 2), [across]: Math.round(c[across] - size[depth] / 2) } as unknown as Point
  const units = unitsBeside(doc, node.group, node.id)
  let [back, ahead] = [0, 0]
  for (const { box: b, grouped } of units) {
    const gap = grouped ? DOWN_GAP / 2 : DOWN_GAP
    if (b[along] >= bar[along] + size[length] || b[along] + b[length] <= bar[along]) continue
    if (middle(b)[across] < c[across]) back = Math.max(back, b[across] + b[depth] + gap - bar[across])
    else ahead = Math.max(ahead, bar[across] + size[depth] + gap - b[across])
  }
  const at = new Map<string, Point>([[node.id, bar]])
  for (const { box, nodes } of units) for (const n of nodes) at.set(n.id, { x: n.x, y: n.y, [across]: n[across] + (middle(box)[across] < c[across] ? -back : ahead) })
  return withPositions({ ...doc, nodes: { ...doc.nodes, [node.id]: { ...next, ...(size.w !== usual.w && { w: size.w }), ...(size.h !== usual.h && { h: size.h }) } } }, at)
}
