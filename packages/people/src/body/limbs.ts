import { colors } from '@chatdraw/colors'
import { line, type Point, pt, W } from '../pen.ts'
/** Where a limb bends and where it ends */
export interface Joint {
  mid: Point
  end: Point
}
export const joint = ([x1, y1]: Point, [x2, y2]: Point, a: number, b: number, side: number): Joint => {
  const dx = x2 - x1,
    dy = y2 - y1,
    d = Math.min(Math.hypot(dx, dy) || 1, a + b - 0.5),
    l = Math.hypot(dx, dy) || 1,
    ux = dx / l,
    uy = dy / l,
    k = (a * a - b * b + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, a * a - k * k)) * side
  return { mid: [x1 + ux * k - uy * h, y1 + uy * k + ux * h], end: [x1 + ux * d, y1 + uy * d] }
}
// Joints bend in a curve instead of a corner
export const toward = ([x, y]: Point, [a, b]: Point, by: number): Point => {
  const l = Math.hypot(a - x, b - y) || 1,
    k = Math.min(by, l * 0.8) / l
  return [x + (a - x) * k, y + (b - y) * k]
}
/** Both halves of an arm are equally long. A hand close to the shoulder shortens both a little, like an arm seen from the front, so that the elbow never folds flat. near only tells which way the elbow points. */
export const reach = (from: Point, to: Point, near: Point | undefined, side: number) => {
  const d = Math.hypot(to[0] - from[0], to[1] - from[1]),
    l = Math.max(23, Math.min(30, d / (2 * Math.sin(Math.PI / 6))))
  if (!near) return joint(from, to, l, l, side)
  const [a, b] = [joint(from, to, l, l, 1), joint(from, to, l, l, -1)],
    far = (j: Joint) => Math.hypot(j.mid[0] - near[0], j.mid[1] - near[1])
  return far(a) < far(b) ? a : b
}
/** The point between two others: 0 is the first, 1 the second */
export const between = ([x, y]: Point, [a, b]: Point, t: number): Point => [x + (a - x) * t, y + (b - y) * t]
/** How far a point is from the line between two others */
export const away = ([x, y]: Point, [a, b]: Point, [c, d]: Point) => {
  const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)))
  return Math.hypot(x - a - (c - a) * t, y - b - (d - b) * t)
}
export const tube = (pts: [Point, Point] | [Point, Point, Point], w: number, fill: string, cap?: 'butt') => {
  const d = pts.length === 2 ? 'M' + pts.map(pt).join('L') : `M${pt(pts[0])}L${pt(toward(pts[1], pts[0], 12))}Q${pt(pts[1])} ${pt(toward(pts[1], pts[2], 12))}L${pt(pts[2])}`
  return line(d, { w: w + W, cap }) + line(d, { w: w - W, stroke: fill, cap })
}
/** A piece of cloth around a limb, flat at both ends */
export const band = (a: Point, b: Point, w: number, fill: string) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    e: Point = [b[0] - ((b[0] - a[0]) / l) * W, b[1] - ((b[1] - a[1]) / l) * W]
  return line(`M${pt(a)}L${pt(b)}`, { w: w + W, cap: 'butt' }) + line(`M${pt(a)}L${pt(e)}`, { w: w - W, stroke: fill, cap: 'butt' })
}
/** A line across a limb, at `t` of its length */
export const across = (a: Point, b: Point, t: number, w = 4, half = 6, cap?: 'butt', stroke?: string) => {
  const p = between(a, b, t),
    l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    nx = (-(b[1] - a[1]) / l) * half,
    ny = ((b[0] - a[0]) / l) * half
  return line(`M${pt([p[0] - nx, p[1] - ny])}L${pt([p[0] + nx, p[1] + ny])}`, { w, cap, stroke })
}
export const dot = (p: Point, w: number, c: string = colors.outline) => line(`M${pt(p)}h.1`, { w, stroke: c })
export const bare = (a: Point, b: Point, w: number, c: string) => line(`M${pt(a)}L${pt(b)}`, { w, stroke: c, cap: 'butt' })
