import { boxOf, portOf, type Box, type PortSide, type Pt } from '../geometry/geometry.ts'
import type { EdgeRoute, LabelSpot, Node } from '../model/model.ts'

/**
 * 사람이 옮긴 선의 경로. 선은 늘 가로와 세로로만 꺾이므로 양 끝의 변과 꺾이는 자리만 알면 다시 그릴 수 있다.
 * 꺾이는 자리는 두 도형의 가운데에서 잰 거리로 저장한다. 그래서 함께 옮기면 모양이 그대로이고, 하나만 옮겨도 따라온다.
 */

/** 선의 끝에서 꺾기 전까지 곧게 나가는 길이 */
const STUB = 24
const flat = (side: PortSide) => side === 'l' || side === 'r'
const outward = (side: PortSide) => (side === 'r' || side === 'b' ? 1 : -1)
const sideTo = ([x, y]: Pt, [tx, ty]: Pt): PortSide => (x === tx ? (ty > y ? 'b' : 't') : tx > x ? 'r' : 'l')
const middleOf = (a: Node, b: Node): Pt => {
  const [p, q] = [boxOf(a), boxOf(b)]
  return [(p.x + p.w / 2 + q.x + q.w / 2) / 2, (p.y + p.h / 2 + q.y + q.h / 2) / 2]
}
/** i번째로 꺾이는 자리가 가로 좌표이면 0, 세로 좌표이면 1 */
const axisAt = (from: PortSide, i: number) => (flat(from) === (i % 2 === 0) ? 0 : 1)

/** 저장한 경로를 지금 도형의 자리에서 다시 그린다. */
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

/** 도형을 가로지르는 선은 읽을 수 없다. 도형을 크게 옮겨 이렇게 되면 엔진이 다시 길을 찾는다. */
export const crossesOwn = (points: Pt[], ends: Box[]) =>
  points
    .slice(1)
    .some(([x, y], i) =>
      ends.some((b) => Math.min(x, points[i]![0]) < b.x + b.w - 1 && Math.max(x, points[i]![0]) > b.x + 1 && Math.min(y, points[i]![1]) < b.y + b.h - 1 && Math.max(y, points[i]![1]) > b.y + 1),
    )

/** 화면에 보이는 경로에서 leg번째 부분을 at으로 옮긴 경로. 양 끝에 붙은 부분을 옮기면 끝은 그대로 두고 그 앞에서 꺾는다. */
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

/** 경로의 처음(0)과 끝(1) 사이에 있는 점 */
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

/** 이름의 가운데를 at에 둘 때 저장할 값. 가장 가까운 선 위의 점에 매달아, 선이 움직이면 이름도 따라온다. */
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
