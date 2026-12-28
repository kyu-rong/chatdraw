import { endOf } from '../geometry/boxes.ts'
import { boxOf, type Box } from '../geometry/geometry.ts'
import { labelWidth } from '../routing/labels.ts'
import { NODE_H, NODE_W, type Doc, type Node } from '../model/model.ts'
import { flowOrder, neighbours } from './flow.ts'
import { STEP_X, STEP_Y, nearestFree, withPositions, type Point } from './spacing.ts'

/** The structure without a fixed frame, and the spot next to a shape chosen by a person */

export interface Cell {
  col: number
  row: number
}

const centerOf = (n: Node) => boxOf(n).x + boxOf(n).w / 2

/** Finds where a grid column is now. openUp pushes columns apart by less than one step, so the order still tells them. */
function columnsOf(nodes: Node[]) {
  const columns: { col: number; center: number }[] = []
  for (const center of nodes.map(centerOf).sort((a, b) => a - b)) {
    const last = columns.at(-1)
    const steps = last ? Math.floor((center - last.center + 40) / STEP_X) : 1
    if (steps) columns.push({ col: last ? last.col + steps : Math.round((center - NODE_W / 2) / STEP_X), center })
  }
  return (col: number) => {
    const near = columns.findLast((c) => c.col <= col) ?? columns[0]
    return near ? near.center - NODE_W / 2 + (col - near.col) * STEP_X : col * STEP_X
  }
}

/** Pushes columns apart until each arrow between side by side boxes is long enough for its label on one line. */
export function openUp(doc: Doc): Doc {
  const pairs = Object.values(doc.edges)
    .filter((e) => e.label && e.from !== e.to && endOf(doc, e.from) && endOf(doc, e.to))
    .map((e) => ({ need: labelWidth(e.label!) + 8, ends: [e.from, e.to].sort((a, b) => boxOf(endOf(doc, a)!).x - boxOf(endOf(doc, b)!).x) as [string, string] }))
    .sort((a, b) => boxOf(endOf(doc, a.ends[0])!).x - boxOf(endOf(doc, b.ends[0])!).x)
  for (const { need, ends } of pairs) {
    const [a, b] = ends.map((id) => boxOf(endOf(doc, id)!)) as [Box, Box]
    const gap = b.x - a.x - a.w
    if (gap < 0 || gap >= need || a.y >= b.y + b.h || b.y >= a.y + a.h) continue
    const right = Object.values(doc.nodes).filter((n) => centerOf(n) >= b.x + b.w / 2 - 1)
    if (right.some((n) => n.pinned)) continue
    doc = withPositions(doc, new Map(right.map((n) => [n.id, { x: n.x + Math.ceil(need - gap), y: n.y }])))
  }
  return doc
}

export function arrangeFree(doc: Doc, targets: string[], cells: Record<string, Cell>): Doc {
  const placed = new Set(Object.keys(doc.nodes).filter((id) => !targets.includes(id)))
  const xOf = columnsOf([...placed].map((n) => doc.nodes[n]!))
  for (const id of flowOrder(doc, targets)) {
    const others = [...placed].map((n) => doc.nodes[n]!)
    const cell = cells[id]
    const { before, after } = neighbours(doc, id)
    const prev = before.find((n) => placed.has(n))
    const next = after.find((n) => placed.has(n))
    const want = cell
      ? { x: xOf(cell.col), y: cell.row * STEP_Y }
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
  const a = boxOf(doc.nodes[anchor]!)
  const others = Object.values(doc.nodes).filter((n) => n.id !== id)
  const horizontal = side === 'left' || side === 'right'
  const sign = side === 'left' || side === 'above' ? -1 : 1
  const want = horizontal ? { x: sign > 0 ? a.x + a.w + STEP_X - NODE_W : a.x - STEP_X, y: a.y } : { x: a.x, y: sign > 0 ? a.y + a.h + STEP_Y - NODE_H : a.y - STEP_Y }
  return nearestFree(want, horizontal ? 'y' : 'x', others)
}
