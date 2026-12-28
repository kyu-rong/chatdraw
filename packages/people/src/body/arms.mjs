import { colors } from '../colors/semantic.mjs'
import { tone } from '../colors/tone.mjs'
import { hairs } from '../clothes/hair.mjs'
import { line, n, pt, W } from '../pen.mjs'
import { handShape } from './hands.mjs'
import { across, away, band, bare, between, dot, tube } from './limbs.mjs'
import { backLine, outline } from './torso.mjs'
const hand = ({ bones, grips, open, gesture, clasp, far, fingers, glove, skin, side, short, sx, hy }, i) => {
  const { mid, end, front } = bones[i],
    turn = (Math.atan2(end[1] - mid[1], end[0] - mid[0]) * 180) / Math.PI,
    color = glove || skin,
    wrist = () => (short && !glove ? bare(between(end, mid, Math.min(0.78, 17 / Math.hypot(mid[0] - end[0], mid[1] - end[1]))), end, 9, skin) : '')
  if (front === 3 || grips.some((p) => away(p, end, end) < 9)) return ''
  if (open === i || open === 2) return handShape('open', end, turn, color, side ? false : end[0] < sx)
  if (gesture[i]) return handShape(gesture[i].kind ?? gesture[i], end, gesture[i].angle ?? turn + (gesture[i].turn ?? 0), color, undefined, wrist())
  // A hand that holds another one: a palm with fingers around the other side and the thumb along it
  if (clasp === i || clasp === 2)
    return `<g transform="translate(${pt(end)}) rotate(${n(turn)})">${line(short ? 'M-8 -6H3.500Q10 -6 10 0T3.500 6H-8' : 'M-8 -7H3.500Q10.500 -7 10.500 0T3.500 7H-8', { fill: skin })}${line('M5.500 -.700h4M5.500 2.700h3.800', { w: 1.8 })}${far[i] ? '' : line('M-4.500 -1.600Q-1.500 -3.900 2.600 -3.700', { w: 1.9 })}</g>`
  if ((end[1] > hy - 16 && Math.abs(turn - 90) < 50) || fingers.length) return dot(end, 14 + W) + dot(end, 14 - W, color)
  return handShape('wrap', end, turn, color, undefined, wrist())
}
/** The fold inside the elbow */
const crease = (p, q2, r, c) => {
  const c0 = [(p[0] + r[0]) / 2 - q2[0], (p[1] + r[1]) / 2 - q2[1]],
    l = Math.hypot(...c0)
  if (l < 9) return ''
  const u = [c0[0] / l, c0[1] / l]
  return line(`M${pt([q2[0] + u[0] * Math.min(9, l * 0.7), q2[1] + u[1] * Math.min(9, l * 0.7)])}l${pt([-u[0] * 4 - u[1] * 1.5, -u[1] * 4 + u[0] * 1.5])}`, { w: 1.8, stroke: tone(c) })
}
/** A round end where the inner lines of a sharply bent arm meet */
const elbow = (a, m, e) => {
  const u = [a[0] - m[0], a[1] - m[1]],
    v = [e[0] - m[0], e[1] - m[1]],
    lv = Math.hypot(...v) || 1,
    cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * lv || 1)
  if (cos < 0.1) return ''
  const k = v[0] * u[1] > v[1] * u[0] ? 7 : -7,
    at = (t) => [m[0] + v[0] * t - (v[1] / lv) * k, m[1] + v[1] * t + (v[0] / lv) * k],
    hit = (d) => {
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
const armpit = (a, b, m, short) => {
  const l = Math.hypot(m[0] - a[0], m[1] - a[1]) || 1,
    d = [(m[0] - a[0]) / l, (m[1] - a[1]) / l],
    h = short ? 8 : 7,
    s = between(a, b, 0.45)
  return line(`M${pt([s[0] - d[1] * h, s[1] + d[0] * h])}L${pt([b[0] - d[1] * h, b[1] + d[0] * h])}`)
}
/** The edge of a vest around a sleeve. With a raised forearm in front of it, only the part that stays visible. */
const armhole = (a, b, cloth, end) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
    h = 6.6,
    p = [a[0] - d[1] * h, a[1] + d[0] * h],
    c = [a[0] - d[0] * 6, a[1] - d[1] * 6],
    r = [a[0] + d[1] * h, a[1] - d[0] * h]
  if (!end) return line(`M${pt(p)}Q${pt(c)} ${pt(r)}`, { fill: cloth })
  const dots = [...Array(21)]
    .map((_, i) => i / 20)
    .map((t) => [0, 1].map((k) => (1 - t) ** 2 * p[k] + 2 * t * (1 - t) * c[k] + t * t * r[k]))
    .filter((o) => away(o, b, end) > 7)
  return dots.length > 1 ? line('M' + dots.map(pt).join('L')) : ''
}
const edge = (a, b, k, end) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    p = [a[0] - ((b[1] - a[1]) / l) * k, a[1] + ((b[0] - a[0]) / l) * k]
  return away(p, b, end) < 7 ? '' : dot(p, W)
}
const blend = (a, b, w, cloth) => bare(between(a, b, -0.12), between(a, b, 0.1), w - 0.2, cloth)
/** Where the outline of the sleeve begins: under a scarf or a hood, at the front edge of the body when the arm reaches forward, else at the shoulder */
const sleeveFrom = ({ hair, side, wear, short, sewn, sx }, { mid, end, front }, a, forward) => {
  if (hairs[hair].wraps && (!front || !side)) return !side && end[1] < a[1] ? 0.74 : 0.55
  if (forward) return Math.max(0.35, Math.min(0.8, (sx + 17 - a[0]) / (mid[0] - a[0] || 1)))
  if (side) return wear.hood ? 0.34 : short ? 0.02 : 0.16
  return sewn ? 0.3 : 0.34
}
/** Cuffs, ribs, buttons and stripes of a sleeve */
const trimmings = ({ wear, second, side, short, cloth }, { mid, end, front }, a, long) => {
  const seen = !front || side
  const along = (t, k, len, w, c) => {
    const p = between(mid, end, t),
      l = Math.hypot(end[0] - mid[0], end[1] - mid[1]) || 1,
      d = [(end[0] - mid[0]) / l, (end[1] - mid[1]) / l]
    return line(`M${pt([p[0] - d[1] * k, p[1] + d[0] * k])}l${pt([d[0] * len, d[1] * len])}`, { w, stroke: c })
  }
  return (
    (wear.cuff ? band(between(mid, end, 0.62), between(mid, end, 0.92), 14, wear.cuff) + across(mid, end, 0.62, 2.2) : '') +
    (wear.bands ? (across(a, mid, 0.62, 4, 5.6, 'butt') + (front && !side ? '' : across(mid, end, 0.5, 4, 5.6, 'butt'))).replaceAll(colors.outline, second ?? colors.outline) : '') +
    (short ? across(a, mid, long - 0.12, 1.8).replace(colors.outline, tone(cloth)) : crease(a, mid, end, cloth)) +
    (wear.rib && seen ? across(mid, end, 0.55, 2.2) + [-3, 0, 3].map((k) => along(0.64, k, 3.5, 1.6, tone(cloth))).join('') : '') +
    (wear.buttons && seen ? along(0.42, 2.5, 0.1, 3, colors.outline) + along(0.55, 2.5, 0.1, 3, colors.outline) : '')
  )
}
/** Joins an arm that is drawn whole to the body in front of it */
const joinWhole = (fig, a, mid) => {
  const { at, sx, sy, hx, hy, side, short, cloth } = fig,
    id = `body${[at, sx, sy, hx, hy].map((v) => Math.round(v * 10)).join('_')}`
  return (
    `<clipPath id="${id}"><path d="${outline(fig)}"/></clipPath><g clip-path="url(#${id})">${line(`M${pt([a[0] - ((mid[0] - a[0]) / Math.hypot(mid[0] - a[0], mid[1] - a[1])) * 7, a[1] - ((mid[1] - a[1]) / Math.hypot(mid[0] - a[0], mid[1] - a[1])) * 7])}L${pt(between(a, mid, 0.05))}`, { w: short ? 12.6 : 10.6, stroke: cloth })}</g>` +
    (side ? backLine(fig) : '')
  )
}
/**
 * The body and the arms share one outline at the shoulder. 'under' puts the ink of the arm behind the body, 'join' paints
 * the arm over the line of the body, and 'over' draws the arm again from below the shoulder, where the armpit begins.
 * 'all' is an arm behind the body, or a sleeve in another color, which is sewn on with a seam.
 */
export const arm = (fig, i, given) => {
  const { whole, far, side, wear, rolled, short, sewn, cloth, skin } = fig,
    pass = whole && given !== 'hand' ? ({ under: 'none', join: 'none', over: 'all' }[given] ?? given) : given
  if (pass === 'none') return ''
  if (pass === 'hand') return hand(fig, i)
  const { mid, end, front } = fig.bones[i],
    a = fig.shoulders[i],
    forward = side && !sewn && !wear.loose && Math.abs(mid[0] - a[0]) > Math.abs(mid[1] - a[1]) * 0.9,
    long = rolled ? 0.42 : forward && short ? 1 : 0.74,
    sleeve = between(a, mid, long)
  if (pass === 'under') return short ? dot(a, 19) + bare(a, sleeve, 19, colors.outline) : tube([a, mid, end], 14, cloth)
  if (pass === 'join') return sewn ? '' : short ? dot(a, 13, cloth) + bare(a, between(a, mid, 0.6), 13, cloth) : dot(a, 11, cloth) + bare(a, between(a, mid, 0.6), 11, cloth)
  const finish = trimmings(fig, fig.bones[i], a, long) + hand(fig, i)
  if (pass === 'all')
    return (
      (short ? tube([a, mid, end], 12, skin) + dot(a, 19) + dot(a, 13, cloth) + band(a, sleeve, 16, cloth) : tube([a, mid, end], 14, cloth)) + (whole && !far[i] ? joinWhole(fig, a, mid) : '') + finish
    )
  const from = between(a, mid, sleeveFrom(fig, fig.bones[i], a, forward)),
    raised = sewn && front && end[1] < a[1]
  return (
    (raised ? armhole(from, mid, cloth) : '') +
    (short
      ? tube([between(a, mid, forward ? 0.93 : 0.6), mid, end], 12, skin, 'butt') +
        band(from, sleeve, 16, cloth) +
        blend(from, mid, 13, cloth) +
        [1, -1].map((k) => edge(from, mid, 8 * k, end)).join('')
      : tube([from, mid, end], 14, cloth, 'butt') + blend(from, mid, 11, cloth) + [1, -1].map((k) => edge(from, mid, 7 * k, end)).join('')) +
    (sewn ? armhole(from, mid, cloth, raised && end) : '') +
    (short ? '' : elbow(from, mid, end)) +
    (forward ? armpit(a, from, mid, short) : '') +
    finish
  )
}
