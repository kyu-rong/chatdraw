import { apart, around, endOf, groupBoxes, isInside } from '../geometry/boxes.ts'
import { boxOf, type Box } from '../geometry/geometry.ts'
import { labelWidth } from '../routing/labels.ts'
import { NODE_H, NODE_W, type Doc, type Node } from '../model/model.ts'
import { flowOrder, neighbours } from './flow.ts'
import { unitsBeside } from './scale.ts'
import { MARGIN, STEP_X, STEP_Y, nearestFree, withPositions, type Point } from './spacing.ts'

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

/** Closes gaps of a row or more that other boxes left between the members of a group. */
function closeUp(doc: Doc, ids: string[]): Doc {
  for (const [axis, size, step] of [
    ['y', 'h', STEP_Y],
    ['x', 'w', STEP_X],
  ] as const) {
    let end: number | undefined
    let back = 0
    const at = new Map<string, Point>()
    for (const n of ids.map((id) => doc.nodes[id]!).sort((a, b) => a[axis] - b[axis])) {
      const gap = end === undefined ? 0 : n[axis] - end
      if (gap >= step) back += gap - (step - (axis === 'y' ? NODE_H : NODE_W))
      at.set(n.id, { x: n.x, y: n.y, [axis]: n[axis] - back })
      end = Math.max(end ?? -Infinity, n[axis] + boxOf(n)[size])
    }
    doc = withPositions(doc, at)
  }
  return doc
}

/** Moves a group or a box as one to the clear spot that keeps its arrows short. */
function moveClear(doc: Doc, id: string, ids: string[]): Doc {
  const box = groupBoxes(doc).get(id) ?? boxOf(doc.nodes[id]!)
  const others = unitsBeside(doc, doc.groups[id] ? doc.groups[id].parent : doc.nodes[id]!.group, id).map((u) => u.box)
  const linked = Object.values(doc.edges).flatMap(({ from, to }) => {
    const [a, b] = [from, to].map((end) => end === id || ids.includes(end))
    const other = a === b ? undefined : endOf(doc, a ? to : from)
    return other ? [boxOf(other)] : []
  })
  const xs = [box.x, ...others.flatMap((o) => [o.x + o.w + STEP_X - NODE_W, o.x - box.w - STEP_X + NODE_W])]
  const ys = [box.y, ...others.flatMap((o) => [o.y, o.y + o.h + STEP_Y - NODE_H, o.y - box.h - STEP_Y + NODE_H])]
  const away = (p: Point, o: Box) => Math.abs(p.x + box.w / 2 - o.x - o.w / 2) + Math.abs(p.y + box.h / 2 - o.y - o.h / 2)
  const spots = xs
    .flatMap((x) => ys.map((y) => ({ x, y })))
    .filter((p) => others.every((o) => apart({ x: p.x - MARGIN, y: p.y - MARGIN, w: box.w + MARGIN * 2, h: box.h + MARGIN * 2 }, o)))
    .map((p) => ({ p, cost: (linked.length ? linked : [box]).reduce((sum, o) => sum + away(p, o), 0) }))
  if (!spots.length) return doc
  const { p } = spots.reduce((a, b) => (b.cost < a.cost ? b : a))
  return withPositions(doc, new Map(ids.map((n) => [n, { x: doc.nodes[n]!.x + p.x - box.x, y: doc.nodes[n]!.y + p.y - box.y }])))
}

/** Keeps boxes out of groups they do not belong to, because a box inside a border reads as a member. What a person placed stays. */
export function onlyMembers(doc: Doc, again = true): Doc {
  const before = doc
  const movable = (ids: string[]) => ids.every((id) => !doc.nodes[id]!.pinned)
  // Inner groups first, so that a group keeps its shape when it moves.
  for (const id of [...groupBoxes(doc).keys()].reverse()) {
    const mine = Object.values(doc.nodes).flatMap((n) => (isInside(doc, n, id) ? [n.id] : []))
    if (!mine.length || doc.groups[id]!.box) continue
    const border = groupBoxes(doc).get(id)!
    const strangers = unitsBeside(doc, doc.groups[id]!.parent, id).filter((u) => !apart(border, u.box))
    if (!strangers.length) continue
    if (movable(mine)) doc = moveClear(closeUp(doc, mine), id, mine)
    else
      for (const { id: stranger, nodes } of strangers) {
        const ids = nodes.map((n) => n.id)
        if (movable(ids)) doc = moveClear(doc, stranger, ids)
      }
  }
  // A group that moved up into its gaps can touch what is inside it, so look once more.
  return again && doc !== before ? onlyMembers(doc, false) : doc
}

/** Pushes rows and columns apart until the borders of groups do not touch. The grid leaves room for the boxes, but not for the title and the space around a group. */
export function partGroups(doc: Doc): Doc {
  const nodes = Object.values(doc.nodes)
  const groups = [...groupBoxes(doc).keys()].filter((id) => nodes.some((n) => isInside(doc, n, id)))
  if (!groups.length) return doc
  const membersOf = (id: string) => (doc.nodes[id] ? [id] : nodes.filter((n) => isInside(doc, n, id)).map((n) => n.id))
  const units = [...groups, ...nodes.map((n) => n.id)].map((id) => ({ id, members: membersOf(id) }))
  const pairs = groups.flatMap((id) => units.filter((u) => u.id !== id && !u.members.some((m) => membersOf(id).includes(m))).map((u) => [{ id, members: membersOf(id) }, u] as const))
  // Each round clears one pair for good, because everything beyond it moves along.
  for (let round = 0; round < pairs.length; round++) {
    const boxes = groupBoxes(doc)
    const borderOf = (id: string) => boxes.get(id) ?? boxOf(doc.nodes[id]!)
    let moved = false
    for (const pair of pairs) {
      const [a, b] = pair.map((u) => borderOf(u.id)) as [Box, Box]
      if (apart({ x: a.x - MARGIN, y: a.y - MARGIN, w: a.w + MARGIN * 2, h: a.h + MARGIN * 2 }, b)) continue
      const [p, q] = pair.map((u) => around(u.members.map((m) => boxOf(doc.nodes[m]!)))) as [Box, Box]
      const [axis, size] = p.y >= q.y + q.h || q.y >= p.y + p.h ? (['y', 'h'] as const) : p.x >= q.x + q.w || q.x >= p.x + p.w ? (['x', 'w'] as const) : []
      if (!axis) continue
      const [first, second, from] = p[axis] < q[axis] ? [a, b, q[axis]] : [b, a, p[axis]]
      const by = Math.ceil(first[axis] + first[size] + MARGIN - second[axis])
      const beyond = Object.values(doc.nodes).filter((n) => boxOf(n)[axis] + boxOf(n)[size] / 2 >= from)
      if (by <= 0 || beyond.some((n) => n.pinned)) continue
      doc = withPositions(doc, new Map(beyond.map((n) => [n.id, { x: n.x, y: n.y, [axis]: n[axis] + by }])))
      moved = true
      break
    }
    if (!moved) break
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
