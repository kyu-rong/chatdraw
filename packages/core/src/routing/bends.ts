import { boxOf, portOf, type Box, type PortSide, type Pt } from '../geometry/geometry.ts'
import type { EdgeRoute, LabelSpot, Node } from '../model/model.ts'

/**
 * The path of an arrow moved by a person. Arrows bend only horizontally and vertically, so the sides at both ends and the bends are enough to draw it again.
 * Bends are stored as distances from the midpoint between the two shapes. So the shape is kept when both move together, and the path follows when only one moves.
 */

/** How far an arrow runs straight from its end before bending */
const STUB = 24
const flat = (side: PortSide) => side === 'l' || side === 'r'
const outward = (side: PortSide) => (side === 'r' || side === 'b' ? 1 : -1)
const sideTo = ([x, y]: Pt, [tx, ty]: Pt): PortSide => (x === tx ? (ty > y ? 'b' : 't') : tx > x ? 'r' : 'l')
const middleOf = (a: Node, b: Node): Pt => {
  const [p, q] = [boxOf(a), boxOf(b)]
  return [(p.x + p.w / 2 + q.x + q.w / 2) / 2, (p.y + p.h / 2 + q.y + q.h / 2) / 2]
}
/** 0 if the i-th bend is a horizontal coordinate, 1 if vertical */
const axisAt = (from: PortSide, i: number) => (flat(from) === (i % 2 === 0) ? 0 : 1)

/** Draws a stored path again from the current positions of the shapes. */
export function bentPath(a: Node, b: Node, { from, to, via }: EdgeRoute, offsetA = 0, offsetB = 0): Pt[] {
  const [s, e] = [portOf(a, from, offsetA), portOf(b, to, offsetB)]
  const middle = middleOf(a, b)
  const points: Pt[] = [s]
  via.forEach((v, i) => {
    const [x, y] = points.at(-1)!
    const axis = axisAt(from, i)
    points.push(axis === 0 ? [v + middle[0], y] : [x, v + middle[1]])
  })
  const [x, y] = points.at(-1)!
  return [...points, flat(to) ? [x, e[1]] : [e[0], y], e]
}

/** An arrow that crosses a shape is unreadable. If a large move causes this, the engine finds a new path. */
export const crossesOwn = (points: Pt[], ends: Box[]) =>
  points
    .slice(1)
    .some(([x, y], i) =>
      ends.some((b) => Math.min(x, points[i]![0]) < b.x + b.w - 1 && Math.max(x, points[i]![0]) > b.x + 1 && Math.min(y, points[i]![1]) < b.y + b.h - 1 && Math.max(y, points[i]![1]) > b.y + 1),
    )

/** The path with its leg-th part moved to at. For a part attached to an end, the end stays and a bend is added before it. */
export function bend(a: Node, b: Node, points: Pt[], leg: number, at: number): EdgeRoute {
  const last = points.length - 2
  const [from, to] = [sideTo(points[0]!, points[1]!), sideTo(points.at(-1)!, points.at(-2)!)]
  const across = (i: number) => (points[i]![0] === points[i + 1]![0] ? 0 : 1)
  const via = points.slice(1, -2).map((_, i) => (i + 1 === leg ? at : points[i + 1]![across(i + 1)]!))
  const stub = (end: Pt, next: Pt, side: PortSide) => {
    const along = flat(side) ? 0 : 1
    return end[along] + outward(side) * Math.min(STUB, Math.abs(next[along] - end[along]) / 3)
  }
  if (leg === 0) via.unshift(stub(points[0]!, points[1]!, from), at)
  if (leg === last) via.push(...(leg === 0 ? [] : [at]), stub(points.at(-1)!, points.at(-2)!, to))
  const middle = middleOf(a, b)
  return { from, to, via: via.map((v, i) => Math.round((v - middle[axisAt(from, i)]!) * 10) / 10) }
}

const lengths = (points: Pt[]) => points.slice(1).map(([x, y], i) => Math.hypot(x - points[i]![0], y - points[i]![1]))

/** A point between the start (0) and the end (1) of a path */
export function pointAt(points: Pt[], t: number): Pt {
  const parts = lengths(points)
  let left = parts.reduce((sum, l) => sum + l, 0) * t
  for (const [i, length] of parts.entries()) {
    if (left <= length || i === parts.length - 1) {
      const k = length ? Math.min(1, left / length) : 0
      const [p, q] = [points[i]!, points[i + 1]!]
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]
    }
    left -= length
  }
  return points[0]!
}

/** The value to store when the middle of a label goes to at. It hangs from the nearest point on the line, so the label follows when the line moves. */
export function spotFor(points: Pt[], at: Pt): LabelSpot {
  const parts = lengths(points)
  const total = parts.reduce((sum, l) => sum + l, 0) || 1
  let [best, far, gone] = [{ t: 0, dx: 0, dy: 0 }, Infinity, 0]
  for (const [i, length] of parts.entries()) {
    const [p, q] = [points[i]!, points[i + 1]!]
    const k = length ? Math.min(1, Math.max(0, ((at[0] - p[0]) * (q[0] - p[0]) + (at[1] - p[1]) * (q[1] - p[1])) / length ** 2)) : 0
    const [dx, dy] = [at[0] - (p[0] + (q[0] - p[0]) * k), at[1] - (p[1] + (q[1] - p[1]) * k)]
    if (Math.hypot(dx, dy) < far) [best, far] = [{ t: (gone + length * k) / total, dx: Math.round(dx), dy: Math.round(dy) }, Math.hypot(dx, dy)]
    gone += length
  }
  return best
}
