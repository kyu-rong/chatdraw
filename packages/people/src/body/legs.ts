import type { Point } from '../pen.ts'
import type { Figure } from './pose.ts'
import { colors, palette, tone } from '@chatdraw/colors'
import { line, n, pt, W } from '../pen.ts'
import { withFeet } from './feet.ts'
import { away, band, between, dot, toward, tube } from './limbs.ts'
/** A seam beside the line from a to b */
const seam = (a: Point, b: Point, k: number, color: string) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    x = (-(b[1] - a[1]) / l) * k,
    y = ((b[0] - a[0]) / l) * k
  return line(`M${pt([a[0] + x, a[1] + y])}L${pt([b[0] + x, b[1] + y])}`, { w: 1.8, stroke: tone(color), dash: '3 2.6' })
}
const kneeFold = (hip: Point, p: Point, end: Point, color: string) =>
  away(p, hip, end) > 22 ? '' : line(`M${pt([p[0] - 3, p[1] + 1])}q3 2.500 5.500 0M${pt([p[0] - 2, p[1] + 6])}q2.500 2 4 -1`, { w: 1.8, stroke: tone(color) })
const hem = (mid: Point, end: Point, t: number, w: number) => {
  const p = between(mid, end, t),
    l = Math.hypot(end[0] - mid[0], end[1] - mid[1]),
    nx = -(end[1] - mid[1]) / l,
    ny = (end[0] - mid[0]) / l
  return line(`M${pt([p[0] - (nx * w) / 2, p[1] - (ny * w) / 2])}L${pt([p[0] + (nx * w) / 2, p[1] + (ny * w) / 2])}`, { w: 2.4, cap: 'butt' })
}
/** A leg in plaster, with the toes out */
const cast = (mid: Point, [x, y]: Point, toe: number, skin: string) =>
  tube([between(mid, [x, y], 0.05), [x, y], [x + 13 * toe, y + 2]], 18, palette.white) +
  (
    [
      [17, 7.5, 4.5],
      [20, 1.5, 6.5],
    ] as const
  )
    .map(([a, b, w]) => dot([x + a * toe, y + b], w + 2.4) + dot([x + a * toe, y + b], w - 1, skin))
    .join('') +
  [0.25, 0.5, 0.75]
    .map((t) => {
      const p = between(mid, [x, y], t)
      return line(`M${pt([p[0] - 6, p[1] - 2])}l12 3.500`, { w: 1.8, stroke: colors.metalShadow })
    })
    .join('')
const leg = ({ hipAt, knees, ankles, toes, bottom, shoes, side, plaster, skin, legColor }: Figure, i: 0 | 1) => {
  const hip = hipAt[i],
    mid = knees[i],
    end = ankles[i],
    creases = () => (shoes ? hem(mid, end, 0.86, 13) : '') + seam(between(hip, mid, 0.25), between(hip, mid, 0.8), side ? 0 : i ? 4 : -4, legColor) + kneeFold(hip, mid, end, legColor)
  return (
    (bottom === 'pants'
      ? tube([hip, mid, end], 15, legColor) + (legColor === colors.outline ? '' : creases())
      : tube([hip, mid, end], bottom === 'skirt' ? 12 : 13, skin) + (bottom === 'shorts' ? band(hip, between(hip, mid, 0.95), 17, legColor) : '')) +
    (plaster === i ? cast(mid, end, toes[i], skin) : '')
  )
}
/** Two points beside a leg, at `t` of the way from a to b */
const acrossLeg = (a: Point, b: Point, t: number, half: number): Point[] => {
  const [x, y] = between(a, b, t),
    l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    [dx, dy] = [((b[1] - a[1]) / l) * half, ((b[0] - a[0]) / l) * half]
  return [
    [x - dx, y + dy],
    [x + dx, y - dy],
  ]
}
/** The outline around all points, as cloth that is stretched over them. Only the waist keeps its corners. */
const around = (waist: [Point, Point], points: Point[]) => {
  const sorted = [...waist, ...points].toSorted((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list: Point[]) => {
    const out: Point[] = []
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out.at(-2)!, out.at(-1)!]
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break
        out.pop()
      }
      out.push(p)
    }
    return out.slice(0, -1)
  }
  const corners = [...half(sorted), ...half(sorted.toReversed())]
  const at = (i: number) => corners[(i + corners.length) % corners.length]!
  // The ends of the hem stay sharper than the bends over the knees and between the legs
  const [left, right] = [Math.min(...corners.map(([x]) => x)), Math.max(...corners.map(([x]) => x))]
  const round = (p: Point, i: number) => {
    if (waist.includes(p)) return pt(p)
    const by = p[0] === left || p[0] === right ? 4 : 18,
      near = (to: Point) => toward(p, to, Math.min(by, Math.hypot(to[0] - p[0], to[1] - p[1]) / 2))
    return `${pt(near(at(i - 1)))}Q${pt(p)} ${pt(near(at(i + 1)))}`
  }
  return `M${corners.map(round).join('L')}Z`
}
/** One shallow curve through the ends of a skirt, as low as they reach */
const skirtHem = (ends: Point[]): Point[] => {
  const byX = ends.toSorted((a, b) => a[0] - b[0]),
    [left, right] = [byX[0]!, byX.at(-1)!],
    sag = Math.max(3, ...ends.map(([x, y]) => y - between(left, right, (x - left[0]) / (right[0] - left[0]))[1]))
  return [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => {
    const [x, y] = between(left, right, t)
    return [x, y + sag * 4 * t * (1 - t)]
  })
}
/** What hangs from the waist over both legs, by the name of the `bottom` */
const over: Partial<Record<Figure['bottom'], (fig: Figure) => string>> = {
  shorts: ({ hx, hy, side, legColor }) =>
    side ? '' : line(`M${n(hx - 6)} ${n(hy + 7)}H${n(hx + 6)}`, { w: 11, stroke: legColor }) + line(`M${n(hx - 9)} ${n(hy + 13.5)}Q${n(hx)} ${n(hy + 11)} ${n(hx + 9)} ${n(hy + 13.5)}`, { w: 3 }),
  /** Around both thighs, with a hem before the knees */
  skirt: ({ hx, hy, hipAt, knees, side, legColor }) => {
    const top = side ? 13 : 15,
      sitting = side && Math.max(knees[0][1], knees[1][1]) - hy < 20,
      ends = ([0, 1] as const).flatMap((i) => acrossLeg(hipAt[i], knees[i], 0.92, sitting ? 11 : 13)),
      // On a chair the cloth also lies under the thighs
      seat: Point[] = sitting ? [[hx - 13, hy + 10]] : [],
      pleat = (i: 0 | 1) => `M${pt([hx + (i ? 5 : -4), hy + 8])}L${pt(between(hipAt[i], knees[i], 0.72))}`
    return (
      line(
        around(
          [
            [hx - top, hy - 2],
            [hx + top, hy - 2],
          ],
          sitting ? [...seat, ...ends.map(([x, y]): Point => [x, Math.min(y, Math.max(hy + 15, knees[0][1] + 6, knees[1][1] + 6))])] : skirtHem(ends),
        ),
        { fill: legColor },
      ) + (sitting ? '' : line(pleat(0) + pleat(1), { w: 2.4, stroke: legColor === colors.outline ? palette.gray[600] : colors.outline }))
    )
  },
  /** A long skirt, down to the ankles */
  maxi: ({ hx, hy, knees, ankles, side, legColor }) => {
    const top = side ? 13 : 15.5,
      fold = (d: string) => line(d, { w: 1.8, stroke: tone(legColor) }),
      hem = ankles.flatMap(([x, y]): Point[] => [
        [x - 11, y - 4],
        [x + 11, y - 4],
      ]),
      [left, right] = [Math.min(...hem.map(([x]) => x)), Math.max(...hem.map(([x]) => x))],
      lap = Math.max(knees[0][1], knees[1][1]) - hy < 20
    if (lap && side) {
      // On a chair it lies on the thighs and falls from the knees
      const knee = Math.max(knees[0][0], knees[1][0]),
        [kneeTop, low] = [Math.min(knees[0][1], knees[1][1]) - 11, Math.max(ankles[0][1], ankles[1][1]) - 4],
        front = Math.max(knee + 10, right)
      return (
        line(
          `M${pt([hx - top, hy - 9])}L${pt([knee, kneeTop])}Q${pt([knee + 12, kneeTop])} ${pt([knee + 12, kneeTop + 13])}L${pt([front, low])}H${n(left)}L${pt([knee - 14, hy + 13])}H${n(hx - top)}Z`,
          { fill: legColor },
        ) + fold(`M${pt([knee + 2, kneeTop + 12])}L${pt([front - 7, low - 5])}M${pt([knee - 6, kneeTop + 16])}L${pt([left + 8, low - 5])}`)
      )
    }
    const wide = knees.flatMap(([x, y]): Point[] => [
      [x - (side ? 9 : 5), y],
      [x + (side ? 9 : 5), y],
    ])
    return (
      line(
        around(
          [
            [hx - top, hy - 2],
            [hx + top, hy - 2],
          ],
          [...wide, ...hem],
        ),
        { fill: legColor },
      ) +
      fold(
        ankles.map(([x, y], i) => `M${pt([hx + (i ? 6 : -6), hy + 12])}L${pt([x + (i ? 2 : -2), y - 10])}`).join('') +
          `M${pt([hx, hy + 18])}L${pt([(left + right) / 2, (ankles[0][1] + ankles[1][1]) / 2 - 12])}`,
      )
    )
  },
}
/** The belt of a ssireum wrestler: around the waist and around the thigh that is in front */
export const belt = ({ satba: c, hx, hy, sx, hipAt, knees, legColor }: Figure) => {
  const pulled = `M${n(hx + 8)} ${n(hy + 10)}L${n(hx + 42)} ${n(hy + 12)}`,
    waist = `M${n(hx - 11 + (sx - hx) * 0.17)} ${n(hy - 5.5)}Q${n(hx)} ${n(hy - 1)} ${n(hx + 42)} ${n(hy - 8)}`,
    p = between(hipAt[1], knees[1], 0.5),
    l = Math.hypot(knees[1][0] - hipAt[1][0], knees[1][1] - hipAt[1][1]) || 1,
    x = (-(knees[1][1] - hipAt[1][1]) / l) * 8.5,
    y = ((knees[1][0] - hipAt[1][0]) / l) * 8.5,
    thigh = `M${pt([p[0] - x, p[1] - y])}L${pt([p[0] + x, p[1] + y])}`
  return (
    line(`M${n(hx - 3)} ${n(hy + 10.6)}H${n(hx + 6)}`, { w: 8, stroke: legColor, cap: 'butt' }) +
    line(`M${n(hx - 1)} ${n(hy + 12)}L${n(hx + 6)} ${n(hy + 13)}`, { w: 9, stroke: legColor }) +
    [pulled, `M${pt([hx + 9, hy - 3])}L${pt([p[0] + x * 0.6, p[1] + y * 0.6])}`, waist, thigh].map((d) => line(d, { w: 9.5, cap: 'butt' }) + line(d, { w: 4.5, stroke: c, cap: 'butt' })).join('')
  )
}
/** Sitting on the floor with crossed legs, seen from the front */
const crossed = ({ hx, hy, legColor }: Figure) =>
  line(`M${n(hx - 22)} ${n(hy)}H${n(hx + 22)}L${n(hx + 12)} ${n(hy + 32)}H${n(hx - 12)}Z`, { fill: legColor, stroke: legColor }) +
  [1, -1]
    .map(
      (k) =>
        tube(
          [
            [hx + k * 8, hy],
            [hx + k * 46, hy + 22],
            [hx - k * 14, hy + 32],
          ],
          16,
          legColor,
        ) + `<ellipse cx="${n(hx - k * 23)}" cy="${n(hy + 33)}" rx="9" ry="6.500" fill="${colors.metal}" stroke="${colors.outline}" stroke-width="${W}"/>`,
    )
    .join('')
/** Sitting on a sofa, seen from the front: short thighs, then the shins */
const seated = ({ hx, hy, floor, bottom, shoes, skin, legColor }: Figure) => {
  const bare = bottom === 'shorts',
    shin = bare ? skin : legColor,
    ks = [-1, 1],
    lower = (k: number) => `M${n(hx + k * 16.5)} ${n(hy + 13)}L${n(hx + k * 15.5)} ${floor - 9}`,
    upper = (k: number) => `M${n(hx + k * 8)} ${n(hy - 2)}L${n(hx + k * 16.5)} ${n(hy + 13)}`,
    both = (f: (k: number) => string, w: number, c: string) => ks.map((k) => line(f(k), { w, stroke: c })).join('')
  const foot = (k: number) =>
    shoes === 'none'
      ? ''
      : line(`M${n(hx + k * 17 - 9.5)} ${floor + 7}V${floor}Q${n(hx + k * 17 - 9)} ${floor - 9} ${n(hx + k * 17)} ${floor - 9}T${n(hx + k * 17 + 9.5)} ${floor}V${floor + 7}Z`, {
          fill: palette.gray[700],
        }) + line(`M${n(hx + k * 17 - 7)} ${floor + 3.5}h14`, { w: 1.6, stroke: colors.metalShadow })
  return (
    both(lower, bare ? 16 : 18, colors.outline) +
    both(lower, bare ? 10 : 12, shin) +
    (shoes === 'none'
      ? ks
          .map((k) => {
            const x = hx + k * 16
            return (
              line(
                `M${n(x - 6.5)} ${floor - 10}V${floor - 3}Q${n(x - 12)} ${floor} ${n(x - 10)} ${floor + 6}Q${n(x)} ${floor + 9} ${n(x + 10)} ${floor + 6}Q${n(x + 12)} ${floor} ${n(x + 6.5)} ${floor - 3}V${floor - 10}`,
                { fill: skin },
              ) + line(`M${n(x - 5)} ${floor + 3.5}v3M${n(x)} ${floor + 4}v3.500M${n(x + 5)} ${floor + 3.5}v3`, { w: 1.4 })
            )
          })
          .join('')
      : '') +
    both(upper, 18, colors.outline) +
    both(upper, 12, legColor) +
    (bare ? '' : both(lower, 12, legColor) + ks.map((k) => line(`M${n(hx + k * 15.5 - 8)} ${floor - 6}h16`, { w: 2.6 })).join('')) +
    ks.map(foot).join('') +
    ks.map((k) => line(`M${n(hx + k * 16.5 - 5)} ${n(hy + 17)}q5 3.500 10 0`, { w: 1.8, stroke: tone(legColor) })).join('')
  )
}
const standing = (fig: Figure) => withFeet(fig, [leg(fig, 0), leg(fig, 1)]) + (over[fig.bottom]?.(fig) ?? '')
/** `legs` of a pose: true, false, 'sit' or 'cross' */
export const legs = (fig: Figure) => (fig.legs === 'cross' ? crossed(fig) : fig.legs === 'sit' ? seated(fig) : fig.legs ? standing(fig) : '')
