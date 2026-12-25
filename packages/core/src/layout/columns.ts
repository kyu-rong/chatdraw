import { sizeOf } from '../geometry/geometry.ts'
import { NODE_W, type Doc, type Node } from '../model/model.ts'
import { templateOf } from '../model/templates.ts'
import { flowOrder, mean, neighbours } from './flow.ts'
import { STEP_X, STEP_Y, nearestFree, roomiest, sized, withPositions, type Point } from './spacing.ts'

/** Structures whose zones run from left to right (services, data flow) */

/** Finds the base coordinate of a zone. A new zone goes between its neighbors, and only the zones after it are pushed. */
export function zoneTrack(doc: Doc, zone: string, axis: 'x' | 'y', step: number, placed: Set<string>) {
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

export function arrangeColumns(doc: Doc, targets: string[]): Doc {
  const placed = new Set(Object.keys(doc.nodes).filter((id) => !targets.includes(id)))
  const fresh = placed.size === 0
  for (const id of flowOrder(doc, targets)) {
    const track = zoneTrack(doc, doc.nodes[id]!.zone!, 'x', STEP_X, placed)
    doc = track.doc
    const { before, after } = neighbours(doc, id)
    const linked = [...before, ...after].filter((n) => placed.has(n)).map((n) => doc.nodes[n]!.y)
    const column = [...placed].map((n) => doc.nodes[n]!).filter((n) => n.x === track.at)
    const want = linked.length ? mean(linked) : column.length ? Math.max(...column.map((n) => n.y)) + STEP_Y : 0
    // Within a column, snap to a scale based on the first node to keep the gaps even.
    const origin = column[0]?.y ?? want
    const y = origin + Math.round((want - origin) / STEP_Y) * STEP_Y
    const p = nearestFree(
      { x: track.at, y },
      'y',
      [...placed].map((n) => doc.nodes[n]!),
    )
    doc = withPositions(doc, new Map([[id, p]]))
    placed.add(id)
  }
  return fresh ? balanceColumns(doc) : doc
}

/** Keeps the order and height of each column, and spreads the columns to fit the box widths and arrow labels. */
export function spreadColumns(doc: Doc): Doc {
  const even = sized(doc, true)
  const xs = [...new Set(Object.values(even.nodes).map((n) => n.x))].sort((a, b) => a - b)
  const step = Math.max(NODE_W, ...Object.values(even.nodes).map((n) => sizeOf(n).w)) + STEP_X - NODE_W
  return roomiest((extra) => withPositions(even, new Map(Object.values(even.nodes).map((n) => [n.id, { x: xs[0]! + xs.indexOf(n.x) * (step + extra), y: n.y }]))))
}

/** Runs only for the first drawing. Sorts each column by its connections and centers the columns vertically. */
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
      scored.sort((a, b) => a.score - b.score).forEach(({ id }, i) => y.set(id, (i - (scored.length - 1) / 2) * STEP_Y))
    }
  }
  return withPositions(doc, new Map(Object.values(doc.nodes).map((n) => [n.id, { x: n.x, y: y.get(n.id)! }])))
}
