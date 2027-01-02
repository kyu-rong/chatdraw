import type { Command } from '../commands/commands.ts'
import { GROUP, groupBoxes, headOf, zoneBoxes } from '../geometry/boxes.ts'
import { boxOf, type Box } from '../geometry/geometry.ts'
import { sequenceBoxes } from '../geometry/messages.ts'
import { isEnd, type Doc, type Edge, type Group, type Node, type ZoneFrame } from '../model/model.ts'
import { sectionsOf, slice, zoneAt } from '../model/sections.ts'

/**
 * A folded group shows as one small card, and the empty space that only the card took shrinks with it.
 * Stored coordinates are always those of the unfolded state, and only the view shrinks. So the layout engine and the AI know nothing about folding, and unfolding restores everything exactly.
 * Each axis shrinks without changing the order, so what was to the left of or above something stays that way.
 */
export interface Folding {
  /** The document to show. A folded group becomes one node with its id, and the arrows touching the card become one per other end. */
  doc: Doc
  /** Every node in view coordinates, hidden ones included. Hidden nodes follow their card. */
  nodes: Record<string, Node>
  x: Axis
  y: Axis
}
interface Axis {
  /** From stored to view coordinates */
  at(v: number): number
  back(v: number): number
}
type Span = [from: number, to: number]

const CARD = { w: 260, h: 120 }
/** A margin that never shrinks. It keeps the gaps between shapes and room for arrows. */
const AIR = 32
const foldings = new WeakMap<Doc, Folding>()

/** The id of the card that stands for it on screen, or its own id if it is visible. */
export function standIn(doc: Doc, id: string): string {
  let out = id
  for (let g = doc.nodes[id]?.group ?? (doc.groups[id] && id); g; g = doc.groups[g]?.parent) if (doc.groups[g]?.folded) out = g
  return out
}

const BUNDLE = 'bundle:'
const between = (a: string, b: string) => [a, b].sort().join('|')
/** The original arrows merged into one line at a card, or empty if the line is not merged. */
export const bundled = (doc: Doc, id: string): Edge[] => (id.startsWith(BUNDLE) ? Object.values(doc.edges).filter((e) => BUNDLE + between(standIn(doc, e.from), standIn(doc, e.to)) === id) : [])

const within = (doc: Doc, group: string | undefined, card: string) => {
  for (let g = group; g; g = doc.groups[g]?.parent) if (g === card) return true
  return false
}
/** What the card says is inside the folded group. Names of inner groups summarize it better, or names of boxes if there are none. */
export const contentsOf = (doc: Doc, card: string): { count: number; names: string[] } => {
  const nodes = Object.values(doc.nodes).filter((n) => n.shape !== 'text' && within(doc, n.group, card))
  const parts = [...Object.values(doc.groups).filter((g) => g.parent === card && !g.around), ...nodes.filter((n) => n.group === card)]
  return { count: nodes.length, names: parts.map((p) => p.label).filter(Boolean) }
}

/** Shrinks the stretches that only cards cross, by as much as the cards shrink. Shifts are integers, so gaps and alignment are kept. */
function axisOf(rigid: Span[], cards: Span[], size: number): Axis {
  const points = [...new Set([...rigid, ...cards].flat())].sort((a, b) => a - b)
  const out = points.slice(0, 1)
  // ponytail: scans everything for each stretch. It runs only for folded diagrams, so switch to a sorted sweep beyond several thousand nodes.
  for (let i = 1; i < points.length; i++) {
    const [from, to] = [points[i - 1]!, points[i]!]
    const over = ([a, b]: Span) => a <= from && b >= to
    const covering = rigid.some(over) ? [] : cards.filter(over)
    const scale = covering.length ? Math.max(...covering.map(([a, b]) => Math.min(1, size / (b - a)))) : 1
    out.push(out[i - 1]! + to - from - Math.floor((to - from) * (1 - scale)))
  }
  const map = (a: number[], b: number[]) => (v: number) => {
    if (!a.length || v <= a[0]!) return v
    const i = a.findIndex((p) => p >= v)
    if (i < 0) return v - a.at(-1)! + b.at(-1)!
    return b[i]! - ((a[i]! - v) * (b[i]! - b[i - 1]!)) / (a[i]! - a[i - 1]!)
  }
  return { at: map(points, out), back: map(out, points) }
}

function axesOf(doc: Doc, boxes: Map<string, Box>): Pick<Folding, 'x' | 'y'> {
  const gone = (group: string | undefined) => Boolean(group && (doc.groups[group]?.folded || standIn(doc, group) !== group))
  const [solid, cards, frames]: [Box[], Box[], (Box & { head: number })[]] = [[], [], []]
  for (const n of Object.values(doc.nodes)) if (standIn(doc, n.id) === n.id) solid.push(boxOf(n))
  for (const key of [undefined, ...sectionsOf(doc).map((g) => g.id)]) if (!gone(key)) solid.push(...sequenceBoxes(slice(doc, key)))
  for (const [id, box] of boxes) {
    if (!gone(id)) frames.push({ ...box, head: headOf(doc.groups[id]!) })
    else if (standIn(doc, id) === id) cards.push(box)
  }
  for (const [id, box] of zoneBoxes(doc)) if (!gone(zoneAt(id).section)) frames.push({ ...box, head: GROUP.head })
  const along = (from: 'x' | 'y', size: 'w' | 'h') =>
    axisOf(
      [
        ...solid.map((b): Span => [b[from] - AIR, b[from] + b[size] + AIR]),
        ...cards.flatMap((b): Span[] => [
          [b[from] - AIR, b[from]],
          [b[from] + b[size], b[from] + b[size] + AIR],
        ]),
        ...frames.flatMap((b): Span[] => [
          [b[from], b[from] + (from === 'y' ? b.head : GROUP.pad)],
          [b[from] + b[size] - GROUP.pad, b[from] + b[size]],
        ]),
      ],
      cards.map((b): Span => [b[from], b[from] + b[size]]),
      CARD[size],
    )
  return { x: along('x', 'w'), y: along('y', 'h') }
}

const same = { at: (v: number) => v, back: (v: number) => v }
/** While dragging, reuse the shrunken shape of like. Shrinking again on every move would make everything else sway. */
export function foldingOf(doc: Doc, like?: Doc): Folding {
  let out = foldings.get(doc)
  if (!out) {
    const folded = Object.values(doc.groups).some((g) => g.folded)
    foldings.set(doc, (out = folded ? reduce(doc, like && foldingOf(like)) : { doc, nodes: doc.nodes, x: same, y: same }))
  }
  return out
}
export const visible = (doc: Doc): Doc => foldingOf(doc).doc

const shifted = new WeakMap<Node, Node>()
/** Nodes shifted by the same amount must be the same object, or their text would be measured again. */
const shift = (n: Node, dx: number, dy: number): Node => {
  if (!dx && !dy) return n
  const [x, y] = [n.x + dx, n.y + dy]
  let out = shifted.get(n)
  if (out?.x !== x || out.y !== y) shifted.set(n, (out = { ...n, x, y }))
  return out
}

function reduce(doc: Doc, like?: Folding): Folding {
  const boxes = groupBoxes(doc)
  const { x, y } = like ?? axesOf(doc, boxes)
  const nodes: Record<string, Node> = {}
  const all: Record<string, Node> = {}
  const groups: Record<string, Group> = {}
  const zones: Record<string, ZoneFrame> = {}
  const place = (b: Box): Box => ({ x: x.at(b.x), y: y.at(b.y), w: x.at(b.x + b.w) - x.at(b.x), h: y.at(b.y + b.h) - y.at(b.y) })
  for (const g of Object.values(doc.groups)) {
    if (standIn(doc, g.id) !== g.id) continue
    const box = g.folded && boxes.get(g.id)
    // Around a folded box goes around its card. If one card hides all of them, there is nothing left to go around.
    const around = g.around && [...new Set(g.around.map((id) => standIn(doc, id)))]
    if (around?.length === 1 && g.around!.length > 1) continue
    const own = g.box ? { ...g, box: place(g.box) } : around ? { ...g, around } : g
    groups[g.id] = box ? { ...own, template: 'free' } : own
    if (!box) continue
    const slot = place(box)
    const { w = Math.min(slot.w, CARD.w), h = Math.min(slot.h, CARD.h) } = like?.doc.nodes[g.id] ?? {}
    // A card does not grow even when something unfolded beside it keeps the space from shrinking fully. It stays at the top left so the fold button does not move.
    nodes[g.id] = { id: g.id, label: g.label, group: g.id, x: slot.x, y: slot.y, w, h, ...(g.emphasis && { emphasis: true }), ...(g.fill && { fill: g.fill }) }
  }
  for (const n of Object.values(doc.nodes)) {
    const card = standIn(doc, n.id)
    const from = card === n.id ? boxOf(n) : boxes.get(card)!
    const to = card === n.id ? { x: x.at(from.x), y: y.at(from.y) } : nodes[card]!
    all[n.id] = shift(n, to.x - from.x, to.y - from.y)
    if (card === n.id) nodes[n.id] = all[n.id]!
  }
  for (const z of Object.values(doc.zones)) zones[z.id] = z.x === undefined ? z : { ...z, ...place(z as Box) }
  const edges: Record<string, Edge> = {}
  const bundles = new Map<string, Edge[]>()
  for (const e of Object.values(doc.edges)) {
    if (!isEnd(doc, e.from) || !isEnd(doc, e.to)) continue
    const [from, to] = [standIn(doc, e.from), standIn(doc, e.to)]
    if (from === e.from && to === e.to) edges[e.id] = e
    else if (from !== to) {
      const key = between(from, to)
      // A path moved by hand only fits between its original shapes.
      const { route: _route, sides: _sides, labelAt: _labelAt, ...line } = e
      bundles.set(key, [...(bundles.get(key) ?? []), { ...line, from, to }])
    }
  }
  for (const [key, all] of bundles) {
    const first = all[0]!
    if (all.length === 1) {
      edges[first.id] = first
      continue
    }
    const { from, to } = first
    const label = all.every((e) => e.label === first.label) && first.label
    const both = all.some((e) => e.from !== from || e.heads === 'both')
    edges[BUNDLE + key] = {
      id: BUNDLE + key,
      from,
      to,
      ...(label && { label }),
      weight: 2,
      ...(both && { heads: 'both' }),
      ...(all.some((e) => e.emphasis) && { emphasis: true }),
      ...(all.every((e) => e.dashed) && { dashed: true }),
    }
  }
  return { doc: { ...doc, nodes, edges, groups, zones }, nodes: all, x, y }
}

/** Turns a command made in view coordinates into stored coordinates. */
export function unfoldedMoves(doc: Doc, commands: Command[]): Command[] {
  const { doc: view, nodes, x, y } = foldingOf(doc)
  if (view === doc) return commands
  const boxes = groupBoxes(doc)
  const back = (p: { x: number; y: number }) => ({ x: Math.round(x.back(p.x)), y: Math.round(y.back(p.y)) })
  // When several are pasted at once their spacing must be kept, so only the top left corner is converted.
  const drawn = commands.flatMap((c) => (c.type === 'add_node' && c.x !== undefined && c.y !== undefined ? [{ x: c.x, y: c.y }] : []))
  const corner = { x: Math.min(...drawn.map((c) => c.x)), y: Math.min(...drawn.map((c) => c.y)) }
  const home = back(corner)
  return commands.map((c): Command => {
    if (c.type === 'add_node' && c.x !== undefined && c.y !== undefined) return { ...c, x: c.x + home.x - corner.x, y: c.y + home.y - corner.y }
    // A copied area keeps its size and its place around the boxes that come with it.
    if (c.type === 'add_group' && c.box && drawn.length) return { ...c, box: { ...c.box, x: c.box.x + home.x - corner.x, y: c.box.y + home.y - corner.y } }
    if ((c.type === 'set_zone' || c.type === 'add_group' || c.type === 'update_group') && c.box) {
      const [a, b] = [back(c.box), back({ x: c.box.x + c.box.w, y: c.box.y + c.box.h })]
      return { ...c, box: { ...a, w: b.x - a.x, h: b.y - a.y } }
    }
    const now = c.type === 'update_node' ? nodes[c.id] : undefined
    if (!now || c.type !== 'update_node' || c.x === undefined || c.y === undefined) return c
    const card = standIn(doc, c.id)
    // A rotated shape moves by its visible border, and a folded one by its card.
    const [from, real] = [boxOf(view.nodes[card]!), card === c.id ? boxOf(doc.nodes[card]!) : boxes.get(card)!]
    const to = back({ x: from.x + c.x - now.x, y: from.y + c.y - now.y })
    return { ...c, x: Math.round(doc.nodes[c.id]!.x + to.x - real.x), y: Math.round(doc.nodes[c.id]!.y + to.y - real.y) }
  })
}

/** Whether it is a card standing for a folded group */
export const isCard = (view: Doc, id: string) => Boolean(view.nodes[id] && view.groups[id])
