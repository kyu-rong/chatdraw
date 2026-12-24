import { NODE_H, NODE_W, type Doc, type Node } from './model.ts'
import { templateOf } from './templates.ts'

export interface Cell {
  col: number
  row: number
}
type Point = { x: number; y: number }

const STEP_X = NODE_W + 112
const STEP_Y = NODE_H + 40
const LANE_STEP = NODE_H + 88
const MARGIN = 16

const collides = (p: Point, others: Node[]) =>
  others.some(
    (n) => Math.abs(n.x - p.x) < NODE_W + MARGIN && Math.abs(n.y - p.y) < NODE_H + MARGIN,
  )

/** 원하는 자리에서 가까운 순서로 빈자리를 찾는다. 캔버스가 무한하므로 반드시 끝난다. */
export function nearestFree(want: Point, axis: 'x' | 'y', others: Node[], forwardOnly = false): Point {
  const step = axis === 'x' ? STEP_X : STEP_Y
  for (let i = 0; ; i++) {
    for (const sign of i === 0 || forwardOnly ? [1] : [1, -1]) {
      const p = { ...want, [axis]: want[axis] + sign * i * step }
      if (!collides(p, others)) return p
    }
  }
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

function neighbours(doc: Doc, id: string) {
  const before: string[] = []
  const after: string[] = []
  for (const e of Object.values(doc.edges)) {
    if (e.to === id && e.from !== id) before.push(e.from)
    if (e.from === id && e.to !== id) after.push(e.to)
  }
  return { before, after }
}

/** 선행 노드가 먼저 오도록 정렬한다. 순환이 있으면 처음 만난 순서를 따른다. */
function flowOrder(doc: Doc, ids: string[]): string[] {
  const wanted = new Set(ids)
  const seen = new Set<string>()
  const out: string[] = []
  const visit = (id: string) => {
    if (!wanted.has(id) || seen.has(id)) return
    seen.add(id)
    for (const prev of neighbours(doc, id).before) visit(prev)
    out.push(id)
  }
  ids.forEach(visit)
  return out
}

const withPositions = (doc: Doc, positions: Map<string, Point>): Doc => {
  const nodes = { ...doc.nodes }
  for (const [id, p] of positions) {
    const n = nodes[id]!
    if (n.x !== p.x || n.y !== p.y) nodes[id] = { ...n, ...p }
  }
  return { ...doc, nodes }
}

/**
 * ids의 자리를 정한다. 그 밖의 노드는 새 영역이 끼어들 때 필요한 만큼만 밀리고,
 * pinned 노드는 어떤 경우에도 움직이지 않는다.
 */
export function arrange(doc: Doc, ids: string[], cells: Record<string, Cell> = {}): Doc {
  const targets = ids.filter((id) => doc.nodes[id] && !doc.nodes[id]!.pinned)
  if (targets.length === 0) return doc
  const { flow } = templateOf(doc.meta.template)
  if (flow === 'columns') return arrangeColumns(doc, targets)
  if (flow === 'lanes') return arrangeLanes(doc, targets)
  return arrangeFree(doc, targets, cells)
}

/** 영역의 기준 좌표를 구한다. 새 영역이면 이웃 영역 사이에 끼우고, 뒤쪽 영역만 밀어낸다. */
function zoneTrack(doc: Doc, zone: string, axis: 'x' | 'y', step: number, placed: Set<string>) {
  const zones = templateOf(doc.meta.template).zones.map((z) => z.id)
  const index = zones.indexOf(zone)
  const settled = Object.values(doc.nodes).filter((n) => placed.has(n.id) && !n.pinned && n.zone)
  const own = settled.find((n) => n.zone === zone)
  if (own) return { doc, at: own[axis] }

  const rank = (n: Node) => zones.indexOf(n.zone!)
  const earlier = settled.filter((n) => rank(n) < index)
  const later = settled.filter((n) => rank(n) > index)
  const nextAt = later.length ? Math.min(...later.map((n) => n[axis])) : undefined
  const at = earlier.length ? Math.max(...earlier.map((n) => n[axis])) + step : (nextAt ?? step) - step
  const push = nextAt === undefined ? 0 : Math.max(0, at + step - nextAt)
  if (push === 0) return { doc, at }
  const moved = new Map(later.map((n) => [n.id, { x: n.x, y: n.y, [axis]: n[axis] + push } as Point]))
  return { doc: withPositions(doc, moved), at }
}

function arrangeColumns(doc: Doc, targets: string[]): Doc {
  const placed = new Set(Object.keys(doc.nodes).filter((id) => !targets.includes(id)))
  const fresh = placed.size === 0
  for (const id of flowOrder(doc, targets)) {
    const track = zoneTrack(doc, doc.nodes[id]!.zone!, 'x', STEP_X, placed)
    doc = track.doc
    const { before, after } = neighbours(doc, id)
    const linked = [...before, ...after].filter((n) => placed.has(n)).map((n) => doc.nodes[n]!.y)
    const column = [...placed].map((n) => doc.nodes[n]!).filter((n) => n.x === track.at)
    const want = linked.length ? mean(linked) : column.length ? Math.max(...column.map((n) => n.y)) + STEP_Y : 0
    // 같은 열에서는 간격이 일정하도록 첫 노드 기준의 눈금에 맞춘다.
    const origin = column[0]?.y ?? want
    const y = origin + Math.round((want - origin) / STEP_Y) * STEP_Y
    const p = nearestFree({ x: track.at, y }, 'y', [...placed].map((n) => doc.nodes[n]!))
    doc = withPositions(doc, new Map([[id, p]]))
    placed.add(id)
  }
  return fresh ? balanceColumns(doc) : doc
}

/** 처음 그릴 때만 실행한다. 열마다 연결된 순서대로 정렬하고 세로 가운데를 맞춘다. */
function balanceColumns(doc: Doc): Doc {
  const columns = Map.groupBy(Object.values(doc.nodes), (n) => n.x)
  const xs = [...columns.keys()].sort((a, b) => a - b)
  const y = new Map(Object.values(doc.nodes).map((n) => [n.id, n.y]))
  for (let sweep = 0; sweep < 6; sweep++) {
    for (const x of sweep % 2 ? xs.toReversed() : xs) {
      const scored = columns.get(x)!.map((n) => {
        const { before, after } = neighbours(doc, n.id)
        const linked = [...before, ...after].filter((id) => doc.nodes[id]!.x !== x).map((id) => y.get(id)!)
        return { id: n.id, score: linked.length ? mean(linked) : y.get(n.id)! }
      })
      scored
        .sort((a, b) => a.score - b.score)
        .forEach(({ id }, i) => y.set(id, (i - (scored.length - 1) / 2) * STEP_Y))
    }
  }
  return withPositions(doc, new Map(Object.values(doc.nodes).map((n) => [n.id, { x: n.x, y: y.get(n.id)! }])))
}

function arrangeLanes(doc: Doc, targets: string[]): Doc {
  const zones = templateOf(doc.meta.template).zones.map((z) => z.id)
  const lane = (n: Node) => zones.indexOf(n.zone!)
  const placed = new Set(Object.keys(doc.nodes).filter((id) => !targets.includes(id)))
  for (const id of flowOrder(doc, targets)) {
    const node = doc.nodes[id]!
    const track = zoneTrack(doc, node.zone!, 'y', LANE_STEP, placed)
    doc = track.doc
    const { before, after } = neighbours(doc, id)
    // 바로 옆 레인으로 넘어가는 흐름은 같은 열에 두어 화살표가 곧게 내려가게 한다.
    const offset = (other: Node) => (Math.abs(lane(other) - lane(node)) === 1 ? 0 : STEP_X)
    const from = before.filter((n) => placed.has(n)).map((n) => doc.nodes[n]!)
    const to = after.filter((n) => placed.has(n)).map((n) => doc.nodes[n]!)
    const x = from.length
      ? Math.max(...from.map((n) => n.x + offset(n)))
      : to.length
        ? Math.min(...to.map((n) => n.x - offset(n)))
        : 0
    const p = nearestFree({ x, y: track.at }, 'x', [...placed].map((n) => doc.nodes[n]!), true)
    doc = withPositions(doc, new Map([[id, p]]))
    placed.add(id)
  }
  return doc
}

function arrangeFree(doc: Doc, targets: string[], cells: Record<string, Cell>): Doc {
  const placed = new Set(Object.keys(doc.nodes).filter((id) => !targets.includes(id)))
  for (const id of flowOrder(doc, targets)) {
    const others = [...placed].map((n) => doc.nodes[n]!)
    const cell = cells[id]
    const { before, after } = neighbours(doc, id)
    const prev = before.find((n) => placed.has(n))
    const next = after.find((n) => placed.has(n))
    const want = cell
      ? { x: cell.col * STEP_X, y: cell.row * STEP_Y }
      : prev
        ? { x: doc.nodes[prev]!.x + STEP_X, y: doc.nodes[prev]!.y }
        : next
          ? { x: doc.nodes[next]!.x - STEP_X, y: doc.nodes[next]!.y }
          : { x: 0, y: 0 }
    doc = withPositions(doc, new Map([[id, nearestFree(want, 'y', others)]]))
    placed.add(id)
  }
  return doc
}

export type Side = 'left' | 'right' | 'above' | 'below'

export function besideOf(doc: Doc, id: string, anchor: string, side: Side): Point {
  const a = doc.nodes[anchor]!
  const others = Object.values(doc.nodes).filter((n) => n.id !== id)
  const horizontal = side === 'left' || side === 'right'
  const sign = side === 'left' || side === 'above' ? -1 : 1
  const want = horizontal ? { x: a.x + sign * STEP_X, y: a.y } : { x: a.x, y: a.y + sign * STEP_Y }
  return nearestFree(want, horizontal ? 'y' : 'x', others)
}
