import type { Figure } from './pose.ts'
import { colors, tone } from '@chatdraw/colors'
import { hairs } from '../clothes/hair.ts'
import { line, type Point, pt, W } from '../pen.ts'
import { handShape } from './hands.ts'
import { across, away, band, bare, between, dot, type Joint, tube } from './limbs.ts'
import { backLine, outline } from './torso.ts'
const hand = ({ arms, bones, grips, glove, skin, side, short, sx, hy }: Figure, i: 0 | 1) => {
  const { shape, angle } = arms[i],
    { mid, end } = bones[i],
    along = (Math.atan2(end[1] - mid[1], end[0] - mid[0]) * 180) / Math.PI,
    color = glove || skin
  if (shape === 'none' || grips.some(({ at }) => away(at, end, end) < 9)) return ''
  if (!shape && end[1] > hy - 16 && Math.abs(along - 90) < 50) return dot(end, 14 + W) + dot(end, 14 - W, color)
  const wrist = short && !glove ? bare(between(end, mid, Math.min(0.78, 17 / Math.hypot(mid[0] - end[0], mid[1] - end[1]))), end, 9, skin) : ''
  // The thumb of an open hand that follows its arm is on the inside
  const flip = shape === 'open' && angle === undefined ? !side && end[0] < sx : undefined
  return handShape(shape ?? 'wrap', end, angle ?? along, color, flip, wrist)
}
/** The fold inside the elbow */
const crease = (p: Point, q2: Point, r: Point, c: string) => {
  const c0: Point = [(p[0] + r[0]) / 2 - q2[0], (p[1] + r[1]) / 2 - q2[1]],
    l = Math.hypot(...c0)
  if (l < 9) return ''
  const u: Point = [c0[0] / l, c0[1] / l]
  return line(`M${pt([q2[0] + u[0] * Math.min(9, l * 0.7), q2[1] + u[1] * Math.min(9, l * 0.7)])}l${pt([-u[0] * 4 - u[1] * 1.5, -u[1] * 4 + u[0] * 1.5])}`, { w: 1.8, stroke: tone(c) })
}
/** A round end where the inner lines of a sharply bent arm meet */
const elbow = (a: Point, m: Point, e: Point) => {
  const u: Point = [a[0] - m[0], a[1] - m[1]],
    v: Point = [e[0] - m[0], e[1] - m[1]],
    lv = Math.hypot(...v) || 1,
    cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * lv || 1)
  if (cos < 0.1) return ''
  const k = v[0] * u[1] > v[1] * u[0] ? 7 : -7,
    at = (t: number): Point => [m[0] + v[0] * t - (v[1] / lv) * k, m[1] + v[1] * t + (v[0] / lv) * k],
    hit = (d: number) => {
      for (let t = 1; t > 0; t -= 0.01) if (away(at(t), a, m) < d) return t
      return 0
    }
  const t = hit(7),
    p = at(t)
  // Where the two inner lines meet they already form a corner
  if (t > 0.9 || !t || (p[0] - m[0]) * u[0] + (p[1] - m[1]) * u[1] < 0.97 * (u[0] ** 2 + u[1] ** 2)) return ''
  return line(`M${pt(at(t))}L${pt(at(hit(5.5 - 1.5 * cos)))}`)
}
/** The fold under an arm that reaches forward */
const armpit = (a: Point, b: Point, m: Point, short: boolean) => {
  const l = Math.hypot(m[0] - a[0], m[1] - a[1]) || 1,
    d: Point = [(m[0] - a[0]) / l, (m[1] - a[1]) / l],
    h = short ? 8 : 7,
    s = between(a, b, 0.45)
  return line(`M${pt([s[0] - d[1] * h, s[1] + d[0] * h])}L${pt([b[0] - d[1] * h, b[1] + d[0] * h])}`)
}
/** The edge of a vest around a sleeve. With a raised forearm in front of it, only the part that stays visible. */
const armhole = (a: Point, b: Point, cloth: string, end?: Point | false) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    d: Point = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
    h = 6.6,
    p: Point = [a[0] - d[1] * h, a[1] + d[0] * h],
    c: Point = [a[0] - d[0] * 6, a[1] - d[1] * 6],
    r: Point = [a[0] + d[1] * h, a[1] - d[0] * h]
  if (!end) return line(`M${pt(p)}Q${pt(c)} ${pt(r)}`, { fill: cloth })
  const dots = [...Array(21)]
    .map((_, i) => i / 20)
    .map((t) => between(between(p, c, t), between(c, r, t), t))
    .filter((o) => away(o, b, end) > 7)
  return dots.length > 1 ? line('M' + dots.map(pt).join('L')) : ''
}
const edge = (a: Point, b: Point, k: number, end: Point) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    p: Point = [a[0] - ((b[1] - a[1]) / l) * k, a[1] + ((b[0] - a[0]) / l) * k]
  return away(p, b, end) < 7 ? '' : dot(p, W)
}
const blend = (a: Point, b: Point, w: number, cloth: string) => bare(between(a, b, -0.12), between(a, b, 0.1), w - 0.2, cloth)
/** Where the outline of the sleeve begins: under a scarf or a hood, at the front edge of the body when the arm reaches forward, else at the shoulder */
const sleeveFrom = ({ hair, side, wear, short, sewn, sx, cx, cy }: Figure, { mid, end }: Joint, a: Point, forward: boolean, front: boolean) => {
  if (hairs[hair].wraps) {
    // The scarf lies over the shoulder, so the arm begins where it comes out below or beside it
    const least = !front || !side ? (!side && end[1] < a[1] ? 0.74 : 0.55) : 0.16
    for (let t = least; t < 0.9; t += 0.05) {
      const [x, y] = between(a, mid, t)
      if (Math.hypot((x - cx) / (short ? 23 : 28), (y - cy - 10) / (short ? 33 : 38)) > 1) return t
    }
    return 0.9
  }
  if (forward) return Math.max(0.35, Math.min(0.8, (sx + 17 - a[0]) / (mid[0] - a[0] || 1)))
  // With the elbow in front of the body, the sleeve begins below the shoulder and not at the neck
  if (side && short && Math.abs(mid[0] - a[0]) > Math.abs(mid[1] - a[1]) * 0.7) return 0.3
  if (side) return wear.hood ? 0.34 : short ? 0.02 : 0.16
  return sewn ? 0.3 : 0.34
}
/** Cuffs, ribs, buttons and stripes of a sleeve */
const trimmings = ({ wear, second, side, short, cloth }: Figure, { mid, end }: Joint, a: Point, long: number, front: boolean) => {
  const seen = !front || side
  const along = (t: number, k: number, len: number, w: number, c: string) => {
    const p = between(mid, end, t),
      l = Math.hypot(end[0] - mid[0], end[1] - mid[1]) || 1,
      d: Point = [(end[0] - mid[0]) / l, (end[1] - mid[1]) / l]
    return line(`M${pt([p[0] - d[1] * k, p[1] + d[0] * k])}l${pt([d[0] * len, d[1] * len])}`, { w, stroke: c })
  }
  return (
    (wear.cuff ? band(between(mid, end, 0.62), between(mid, end, 0.92), 14, wear.cuff) + across(mid, end, 0.62, 2.2) : '') +
    (wear.bands ? across(a, mid, 0.62, 4, 5.6, 'butt', second) + (seen ? across(mid, end, 0.5, 4, 5.6, 'butt', second) : '') : '') +
    (short ? across(a, mid, long - 0.12, 1.8, 6, undefined, tone(cloth)) : crease(a, mid, end, cloth)) +
    (wear.rib && seen ? across(mid, end, 0.55, 2.2) + [-3, 0, 3].map((k) => along(0.64, k, 3.5, 1.6, tone(cloth))).join('') : '') +
    (wear.buttons && seen ? along(0.42, 2.5, 0.1, 3, colors.outline) + along(0.55, 2.5, 0.1, 3, colors.outline) : '')
  )
}
/** Joins an arm that is drawn whole to the body in front of it */
const joinWhole = (fig: Figure, a: Point, mid: Point) => {
  const { at, sx, sy, hx, hy, side, short, cloth } = fig,
    id = `body${[at, sx, sy, hx, hy].map((v) => Math.round(v * 10)).join('_')}`
  return (
    `<clipPath id="${id}"><path d="${outline(fig)}"/></clipPath><g clip-path="url(#${id})">${line(`M${pt([a[0] - ((mid[0] - a[0]) / Math.hypot(mid[0] - a[0], mid[1] - a[1])) * 7, a[1] - ((mid[1] - a[1]) / Math.hypot(mid[0] - a[0], mid[1] - a[1])) * 7])}L${pt(between(a, mid, 0.05))}`, { w: short ? 12.6 : 10.6, stroke: cloth })}</g>` +
    (side ? backLine(fig) : '')
  )
}
type Pass = 'under' | 'join' | 'over' | 'all' | 'hand' | 'none'
/**
 * The body and the arms share one outline at the shoulder. 'under' puts the ink of the arm behind the body, 'join' paints
 * the arm over the line of the body, and 'over' draws the arm again from below the shoulder, where the armpit begins.
 * 'all' is an arm behind the body, or a sleeve in another color, which is sewn on with a seam.
 */
export const arm = (fig: Figure, i: 0 | 1, given: Pass) => {
  const { whole, far, side, wear, rolled, short, sewn, cloth, skin } = fig,
    pass = whole && !hairs[fig.hair].wraps && given !== 'hand' ? (given === 'over' ? 'all' : given === 'all' ? given : 'none') : given
  if (pass === 'none') return ''
  if (pass === 'hand') return hand(fig, i)
  const { mid, end } = fig.bones[i],
    front = fig.arms[i].elbow !== undefined,
    a = fig.shoulders[i],
    /** A bare forearm that is bent back crosses the sleeve in front of it */
    bentBack = short && (a[0] - mid[0]) * (end[0] - mid[0]) + (a[1] - mid[1]) * (end[1] - mid[1]) > 0,
    forward = side && !sewn && !wear.loose && !bentBack && Math.abs(mid[0] - a[0]) > Math.abs(mid[1] - a[1]) * 0.9,
    long = rolled ? 0.42 : forward && short ? 1 : 0.74,
    sleeve = between(a, mid, long)
  if (pass === 'under') return short ? dot(a, 19) + bare(a, sleeve, 19, colors.outline) : tube([a, mid, end], 14, cloth)
  if (pass === 'join') return sewn ? '' : short ? dot(a, 13, cloth) + bare(a, between(a, mid, forward ? 0.75 : 0.6), 13, cloth) : dot(a, 11, cloth) + bare(a, between(a, mid, 0.6), 11, cloth)
  const folded = bentBack ? tube([between(a, mid, Math.min(0.96, long + 0.04)), mid, end], 12, skin, 'butt') : ''
  const finish = (bentBack ? '' : trimmings(fig, fig.bones[i], a, long, front)) + hand(fig, i)
  if (pass === 'all')
    return (
      (short ? tube([a, mid, end], 12, skin) + dot(a, 19) + dot(a, 13, cloth) + band(a, sleeve, 16, cloth) + folded : tube([a, mid, end], 14, cloth)) +
      (whole && !far[i] ? joinWhole(fig, a, mid) : '') +
      finish
    )
  // A piece of the sleeve always shows, also when a scarf covers the shoulder
  const from = between(a, mid, Math.min(sleeveFrom(fig, fig.bones[i], a, forward, front), long - (short ? 0.4 : 0.1))),
    raised = sewn && front && end[1] < a[1]
  return (
    (raised ? armhole(from, mid, cloth) : '') +
    (short
      ? tube([between(a, mid, forward ? 0.93 : 0.6), mid, end], 12, skin, 'butt') +
        band(from, sleeve, 16, cloth) +
        blend(from, mid, 13, cloth) +
        [1, -1].map((k) => edge(from, mid, 8 * k, end)).join('') +
        folded
      : tube([from, mid, end], 14, cloth, 'butt') + blend(from, mid, 11, cloth) + [1, -1].map((k) => edge(from, mid, 7 * k, end)).join('')) +
    (sewn ? armhole(from, mid, cloth, raised && end) : '') +
    (short ? '' : elbow(from, mid, end)) +
    (forward ? armpit(a, from, mid, short) : '') +
    finish
  )
}
