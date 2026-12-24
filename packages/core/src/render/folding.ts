import type { Command } from '../commands/commands.ts'
import { GROUP, groupBoxes, headOf, zoneBoxes } from '../geometry/boxes.ts'
import { boxOf, type Box } from '../geometry/geometry.ts'
import { sequenceBoxes } from '../geometry/messages.ts'
import type { Doc, Edge, Group, Node, ZoneFrame } from '../model/model.ts'
import { sectionsOf, slice, zoneAt } from '../model/sections.ts'

/**
 * 접은 그룹은 작은 카드 한 장으로 보이고, 카드만 차지하던 빈 공간도 함께 줄어든다.
 * 저장된 좌표는 늘 모두 편 상태이고 화면만 줄인다. 그래서 배치 엔진과 AI는 접힘을 모르고, 펴면 정확히 원래대로 돌아온다.
 * 가로와 세로를 각각 순서가 바뀌지 않게 줄이므로 무엇이 무엇의 왼쪽이고 위쪽이었는지는 그대로 남는다.
 */
export interface Folding {
  /** 화면에 보일 문서. 접은 그룹은 그 id를 가진 노드 하나로, 카드에 닿는 선은 상대마다 하나로 줄어든다. */
  doc: Doc
  /** 숨은 것까지 모든 노드를 화면의 좌표로. 숨은 것은 카드를 따라다닌다. */
  nodes: Record<string, Node>
  x: Axis
  y: Axis
}
interface Axis {
  /** 저장된 좌표를 화면의 좌표로 */
  at(v: number): number
  back(v: number): number
}
type Span = [from: number, to: number]

const CARD = { w: 260, h: 120 }
/** 줄이지 않는 둘레. 도형 사이의 간격과 선이 지나갈 길을 남긴다. */
const AIR = 32
const foldings = new WeakMap<Doc, Folding>()

/** 화면에서 그것을 대신하는 카드의 id. 보이는 것이면 자신의 id이다. */
export function standIn(doc: Doc, id: string): string {
  let out = id
  for (let g = doc.nodes[id]?.group ?? (doc.groups[id] && id); g; g = doc.groups[g]?.parent) if (doc.groups[g]?.folded) out = g
  return out
}

const BUNDLE = 'bundle:'
const between = (a: string, b: string) => [a, b].sort().join('|')
/** 카드에 닿아 한 줄로 합쳐진 선의 원래 선들. 합친 선이 아니면 비어 있다. */
export const bundled = (doc: Doc, id: string): Edge[] => (id.startsWith(BUNDLE) ? Object.values(doc.edges).filter((e) => BUNDLE + between(standIn(doc, e.from), standIn(doc, e.to)) === id) : [])

const within = (doc: Doc, group: string | undefined, card: string) => {
  for (let g = group; g; g = doc.groups[g]?.parent) if (g === card) return true
  return false
}
/** 카드에 적을, 접은 그룹에 든 것. 안에 그룹이 있으면 그 이름이, 없으면 박스의 이름이 내용을 더 잘 요약한다. */
export const contentsOf = (doc: Doc, card: string): { count: number; names: string[] } => {
  const nodes = Object.values(doc.nodes).filter((n) => n.shape !== 'text' && within(doc, n.group, card))
  const parts = [...Object.values(doc.groups).filter((g) => g.parent === card), ...nodes.filter((n) => n.group === card)]
  return { count: nodes.length, names: parts.map((p) => p.label).filter(Boolean) }
}

/** 카드만 지나는 구간을 카드가 작아지는 만큼 줄인다. 옮기는 거리는 정수여서 간격과 줄 맞춤이 그대로 남는다. */
function axisOf(rigid: Span[], cards: Span[], size: number): Axis {
  const points = [...new Set([...rigid, ...cards].flat())].sort((a, b) => a - b)
  const out = points.slice(0, 1)
  // ponytail: 구간마다 모두 훑는다. 접은 그림에서만 하는 일이고, 수천 개를 넘으면 정렬해 훑는 방식으로 바꾼다.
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
/** 끄는 동안에는 like의 줄인 모양을 그대로 쓴다. 옮길 때마다 다시 줄이면 다른 것이 함께 출렁인다. */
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
/** 같은 만큼 옮긴 노드는 늘 같은 객체여야 글자를 다시 재지 않는다. */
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
    groups[g.id] = box ? { ...g, template: 'free' } : g
    if (!box) continue
    const slot = place(box)
    const { w = Math.min(slot.w, CARD.w), h = Math.min(slot.h, CARD.h) } = like?.doc.nodes[g.id] ?? {}
    // 옆에 펼쳐진 것이 있어 자리가 다 줄지 않아도 카드는 커지지 않는다. 접기 단추가 제자리에 있도록 왼쪽 위에 둔다.
    nodes[g.id] = { id: g.id, label: g.label, group: g.id, x: slot.x, y: slot.y, w, h }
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
    if (!doc.nodes[e.from] || !doc.nodes[e.to]) continue
    const [from, to] = [standIn(doc, e.from), standIn(doc, e.to)]
    if (from === e.from && to === e.to) edges[e.id] = e
    else if (from !== to) {
      const key = between(from, to)
      // 옮긴 경로는 원래 도형 사이에서만 맞는다.
      const { route: _route, labelAt: _labelAt, ...line } = e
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

/** 화면의 좌표로 만든 명령을 저장할 좌표로 바꾼다. */
export function unfoldedMoves(doc: Doc, commands: Command[]): Command[] {
  const { doc: view, nodes, x, y } = foldingOf(doc)
  if (view === doc) return commands
  const boxes = groupBoxes(doc)
  const back = (p: { x: number; y: number }) => ({ x: Math.round(x.back(p.x)), y: Math.round(y.back(p.y)) })
  // 여러 개를 한꺼번에 붙일 때는 서로의 간격이 그대로여야 하므로 왼쪽 위 모서리만 바꾼다.
  const drawn = commands.filter((c) => c.type === 'draw_node')
  const corner = { x: Math.min(...drawn.map((c) => c.x)), y: Math.min(...drawn.map((c) => c.y)) }
  const home = back(corner)
  return commands.map((c): Command => {
    if (c.type === 'draw_node') return { ...c, x: c.x + home.x - corner.x, y: c.y + home.y - corner.y }
    if (c.type === 'set_zone' && c.box) {
      const [a, b] = [back(c.box), back({ x: c.box.x + c.box.w, y: c.box.y + c.box.h })]
      return { ...c, box: { ...a, w: b.x - a.x, h: b.y - a.y } }
    }
    const now = (c.type === 'move_node' || c.type === 'resize_node') && nodes[c.id]
    if (!now) return c
    const card = standIn(doc, c.id)
    // 돌린 도형은 눈에 보이는 테두리를, 접힌 것은 카드를 기준으로 옮긴다.
    const [from, real] = [boxOf(view.nodes[card]!), card === c.id ? boxOf(doc.nodes[card]!) : boxes.get(card)!]
    const to = back({ x: from.x + c.x - now.x, y: from.y + c.y - now.y })
    return { ...c, x: Math.round(doc.nodes[c.id]!.x + to.x - real.x), y: Math.round(doc.nodes[c.id]!.y + to.y - real.y) }
  })
}

/** 접은 그룹을 대신해 화면에 놓인 카드인가 */
export const isCard = (view: Doc, id: string) => Boolean(view.nodes[id] && view.groups[id])
