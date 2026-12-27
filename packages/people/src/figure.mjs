import { C, INK, line, SKIN, W } from './pen.mjs'
import { tops, sides, tone, hairs, beard, DENIM, NAVY } from './wardrobe.mjs'
// One skeleton. A pose gives only where hands and feet go; elbows and knees are computed.
export { DENIM, NAVY }
export const skins = ['#ffe6d5', '#f8cda9', '#e0a878', '#c98d5e', '#b0764b', '#99623f']
export const dyes = { black: INK, brown: '#7a4a2a', blond: '#f2c65a', red: '#c8552d', gray: '#b9bcc2', blue: '#5b7fd6' }
/** Who plays the person standing at a spot. It overrides the skin, hair and glasses of a scene. */
let cast = () => ({}),
  skinNow = SKIN
export const setCast = (f) => {
  cast = f
}
const n = (v) => Math.round(v * 10) / 10
const joint = ([x1, y1], [x2, y2], a, b, side) => {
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
const toward = ([x, y], [a, b], by) => {
  const l = Math.hypot(a - x, b - y) || 1,
    k = Math.min(by, l * 0.8) / l
  return [x + (a - x) * k, y + (b - y) * k]
}
const pt = (p) => p.map(n).join(' ')
const tube = (pts, w, fill, cap) => {
  const d = pts.length < 3 ? 'M' + pts.map(pt).join('L') : `M${pt(pts[0])}L${pt(toward(pts[1], pts[0], 12))}Q${pt(pts[1])} ${pt(toward(pts[1], pts[2], 12))}L${pt(pts[2])}`
  return line(d, { w: w + W, cap }) + line(d, { w: w - W, stroke: fill, cap })
}
/** Both halves of an arm are equally long. A hand close to the shoulder shortens both a little, like an arm seen from the front, so that the elbow never folds flat. near only tells which way the elbow points. */
const reach = (from, to, near, side) => {
  const d = Math.hypot(to[0] - from[0], to[1] - from[1]),
    l = Math.max(23, Math.min(30, d / (2 * Math.sin(Math.PI / 6))))
  if (!near) return joint(from, to, l, l, side)
  const [a, b] = [1, -1].map((v) => joint(from, to, l, l, v)),
    far = (j) => Math.hypot(j.mid[0] - near[0], j.mid[1] - near[1])
  return far(a) < far(b) ? a : b
}
const eye = (x, y) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="2.2" ry="2.8" fill="${INK}" stroke="none"/>`
const faces = {
  calm: (e) => e.eyes + e.mouth(line('M-4 10h8')),
  smile: (e) => e.eyes + e.mouth(line('M-6 8q6 6 12 0')),
  grin: (e) => line('M-10 -1q3 -4 6 0M4 -1q3 -4 6 0') + e.mouth(line('M-7 6h14q-1 9 -7 9t-7 -9z', { fill: '#fff' })),
  sad: (e) => e.eyes + e.brow(line('M-12 -7l6 -3M12 -7l-6 -3')) + e.mouth(line('M-5 12q5 -5 10 0')),
  worry: (e) => e.eyes + e.brow(line('M-12 -7l6 -3M12 -7l-6 -3')) + e.mouth(line('M-7 10q2.500 -4 5 0t5 0t4 -1')),
  angry: (e) => e.eyes + e.brow(line('M-12 -10l7 4M12 -10l-7 4')) + e.mouth(line('M-5 12q5 -5 10 0')),
  surprise: (e) => e.eyes + e.brow(line('M-11 -9q3 -3 6 -1M11 -9q-3 -3 -6 -1')) + e.mouth(`<ellipse cy="10" rx="3.500" ry="4.500" fill="${INK}" stroke="none"/>`),
  doubt: (e) => e.eyes + e.brow(line('M-11 -7.400h7M4 -10q4 -3 7 1')) + e.mouth(line('M-5 11l9 -3')),
  kiss: (e) => line('M-10 -1q3 3 6 0') + eye(7, -1) + e.mouth(`<ellipse cx="3" cy="10" rx="2.600" ry="3" fill="#d9655a" stroke="${INK}" stroke-width="2"/>`),
  wince: (e) => line('M-11 -4l6 3l-6 3M11 -4l-6 3l6 3') + e.mouth(`<ellipse cy="10" rx="4.500" ry="4" fill="${INK}" stroke="none"/>`),
  sleep: (e) => line('M-11 0q3.500 3 7 0M4 0q3.500 3 7 0') + e.mouth(line('M-3 10h6')),
  tired: (e) => e.eyes + e.brow(line('M-12 -4.500l7 -2.500M12 -4.500l-7 -2.500')) + e.mouth(line('M-3.500 11h7')),
  talk: (e) => e.eyes + e.mouth(line('M-5 7h10q-1 7 -5 7t-5 -7z', { fill: INK })),
}
const glasses =
  `<g fill="#fff" fill-opacity=".6" stroke="${INK}" stroke-width="2.4"><circle cx="-8" cy="-1" r="5.800"/><circle cx="8" cy="-1" r="5.800"/></g>` +
  line('M-2 -3q2 -1.500 4 0M-14 -3l-5.300 -1M14 -3l2.500 -.5', { w: 2.4 })

/** Hands seen from the side, pointing right, the thumb on top. Every part is [x1, y1, x2, y2, width]; they share one outline. */
const HANDS = {
  point: {
    parts: [
      [-7, 0, 1, 0, 14],
      [2, -3.4, 19, -3.4, 7.4],
      [-3, -5, 4, -8.4, 6.6],
    ],
    lines: 'M.5 1.200h7M.5 4.200h5.500',
  },
  vee: {
    parts: [
      [-7, 0, 1, 0, 14],
      [3, -3, 18, -10, 7.4],
      [3, 2.5, 19, 5, 7.4],
    ],
    lines: 'M-3 4.500Q1 6.500 3 2.500',
  },
  cigarette: {
    parts: [
      [-3, 1, 1, 1, 16],
      [2, -3.6, 14, -3.6, 7],
      [2, 3.6, 13, 3.6, 7],
      [-3, -5, 5, -9.5, 5.8],
    ],
    lines: 'M4 0H12M-7 2H-1.500M-7 5.500H-2',
  },
  strum: {
    parts: [
      [-6, 0, 1, 0, 14],
      [2, -4.5, 10, -6, 5.8],
      [3, 0, 13, 0, 5.8],
      [2, 4.5, 10, 6, 5.8],
    ],
    lines: '',
  },
  pinch: {
    parts: [
      [-6, 0, 0, 0, 14],
      [0, -4.6, 11, -3.5, 6.6],
      [0, 4.6, 10, 3.4, 6.6],
    ],
    lines: '',
  },
  /** An open hand with its thumb on the side of `angle` - 90 */
  open: {
    parts: [
      [-4, 0, 3, 0, 15],
      [3, -6, 12, -8, 5.6],
      [4, -2, 15, -2.7, 5.6],
      [4, 2, 15, 2.7, 5.6],
      [3, 6, 12, 8, 5.6],
      [-4, -4, 2, -12, 5.6],
    ],
    lines: '',
  },
  thumb: { parts: [[0, 0, 9, 0, 5.8]], lines: '' },
  /** Pressed together with the other hand, seen from the front */
  palm: {
    parts: [
      [-3, 0, 12, 0, 9.5],
      [10, 0, 20, 0, 7],
    ],
    lines: 'M-2 0Q4 -1.500 8 0',
  },
  flat: { parts: [[-6, 0, 5, 0, 14]], lines: 'M4 -2.500h5M5 1.500h4.500' },
  /** Fingers without a thumb: every hand that has no `gesture` */
  wrap: { parts: [[-3.5, 0, 1, 0, 15]], lines: 'M1.500 -3.400h5M2 0h5.500M1.500 3.400h5' },
  /** Around the edge of a thing, the thumb on top of it. Only where the thumb really touches something. */
  clutch: {
    parts: [
      [-3.5, 0.5, 1.5, 0.5, 14.5],
      [-4, -3, 3, -9, 6],
    ],
    lines: 'M2.500 -2.200h5M3 1h5.200M2.500 4.200h4.600',
  },
  /** A flat thing between the thumb, seen in front of it, and the fingers behind it */
  hold: {
    parts: [
      [-4, 1, 1, 1, 14.5],
      [-3, -4, 7, -5, 6.2],
    ],
    lines: 'M1.500 .5h6M1.500 3.800h5',
  },
  /** A fist around a handle that runs along x: the fingers go across it. Give its direction as `angle`. */
  grip: {
    parts: [
      [-2, -1, 2, -1, 15],
      [-1.5, 2, 1.5, 2, 13],
    ],
    lines: 'M-3.600 -7.500V0M0 -8V.5M3.600 -7.500V0',
  },
}
const handShape = (kind, at, turn, skin, flip = Math.cos((turn * Math.PI) / 180) < -0.01, wrist = '') => {
  const { parts, lines } = HANDS[kind],
    draw = (k, c) => parts.map(([a, b, x, y, w]) => line(`M${a} ${b}L${x} ${y}`, { w: w + k * W, stroke: c })).join('')
  const T = `<g transform="translate(${pt(at)}) rotate(${n(turn)})${flip ? ' scale(1 -1)' : ''}${kind === 'open' ? ' scale(.88)' : ''}">`
  return T + draw(1, INK) + '</g>' + wrist + T + draw(-1, skin) + (lines ? line(lines, { w: 1.7 }) : '') + '</g>'
}
/**
 * Side view with one busy hand: hands:[busy, 'rest']. The busy arm becomes the far one and the near arm hangs beside the
 * body, so both hands show and no arm hangs below the other.
 */
const rested = (given) => {
  let pose = given
  if (pose.hands[0] === 'rest') pose = { ...pose, hands: [pose.hands[1], 'rest'], bend: [...(pose.bend ?? [1, -1])].reverse(), gesture: [...(pose.gesture ?? [])].reverse() }
  if (pose.hands[1] !== 'rest') return pose
  const [x, y] = pose.hip ?? [0, 142],
    front = x + (pose.lean ?? 0),
    idle = [x + 25, y - 7, front + 25, y - 31, 1, 11]
  if (pose.hands[0] === 'rest') return { ...pose, hands: [[x - 9, y + 3, x - 13, y - 25], idle] }
  const [hx, hy, ex = 0, ey = 0] = pose.hands[0],
    { gesture: q = [], bend = [1, -1], clasp = -1, open = -1 } = pose
  if (hx < x + 12) return { ...pose, hands: [pose.hands[0], idle] }
  // The elbow of the busy arm stays in front of the body, far enough from the hand for a whole forearm
  const mx = Math.max(ex, front + 22),
    my = Math.min(y - 18, Math.max(ey, hy + Math.sqrt(Math.max(0, 27 ** 2 - (hx - mx) ** 2)) * (hy > y - 24 ? -1 : 1)))
  return {
    ...pose,
    hands: [
      [x - 9, y + 3, x - 13, y - 25],
      [hx, hy, mx, hy > y - 24 ? Math.max(y - 46, hy - Math.sqrt(Math.max(0, 27 ** 2 - (hx - mx) ** 2))) : my, 1, 11],
    ],
    gesture: [null, q[0] ?? (clasp === 0 || open === 0 || open === 2 ? undefined : 'wrap')],
    bend: [bend[1], bend[0]],
    far: [false, true],
    clasp: clasp === 0 ? 1 : clasp,
    open: open === 0 ? 1 : open,
    top1: true,
  }
}
export function person(given) {
  const pose = rested(given)
  const look0 = cast(pose.at ?? 0)
  const {
    at = 0,
    flip = false,
    hip = [0, 142],
    lean = 0,
    hands,
    feet = [
      [-12, 206],
      [12, 206],
    ],
    bend = [1, -1],
    knee = [1, -1],
    toes = [-1, 1],
    far = [false, false],
    nod = [0, 0],
    look = 0,
    up = 0,
    face = 'calm',
    hair = 'short',
    shirt = 'blue',
    pants = INK,
    held = '',
    behind = '',
    over = '',
    grips = [],
    fingers = [],
    gesture = [],
    satba = '',
    skates = false,
    rolled = false,
    whole = false,
    floor = 205,
    heel = -1,
    glove = '',
    top1 = false,
    tilt = 0,
    plaster = -1,
    shoes = '',
    clasp = -1,
    open = -1,
    part = 'all',
    side = false,
    legs = true,
    skin = SKIN,
    dye = INK,
    specs = false,
    top = 'sweater',
    bottom = 'pants',
    accent = C.yellow,
    second,
    beard: hasBeard = false,
  } = { ...pose, ...look0, ...pose.must }
  skinNow = skin
  if (!tops[top]) throw Error(`No top '${top}': ${Object.keys(tops).join(' ')}`)
  if (!hairs(dye, side)[hair]) throw Error(`No hair '${hair}': ${Object.keys(hairs(dye, side)).join(' ')}`)
  if (face !== 'none' && !faces[face]) throw Error(`No face '${face}': ${Object.keys(faces).join(' ')}`)
  for (const k of gesture) if (k && !HANDS[k.kind ?? k]) throw Error(`No hand '${k.kind ?? k}': ${Object.keys(HANDS).join(' ')}`)
  const wear = tops[top],
    color = C[shirt] ?? shirt,
    legColor = wear.pants ? (second ?? wear.pants) : pants
  const [hx, hy] = hip,
    sx = hx + lean,
    sy = hy - 60,
    cx = sx + lean * 0.25 + nod[0],
    cy = sy - 34 + nod[1]
  const sh = side
      ? [
          [sx - 5, sy + 6],
          [sx + 3, sy + 6],
        ]
      : [
          [sx - 16, sy + 4],
          [sx + 16, sy + 4],
        ],
    hipAt = side
      ? hy > 153 && hy < 162
        ? [
            [hx, hy],
            [hx, hy],
          ]
        : [
            [hx - 3, hy],
            [hx + 3, hy],
          ]
      : [
          [hx - 8, hy],
          [hx + 8, hy],
        ],
    half = side ? [16, 13] : [22, 16]
  hands.forEach((h, i) => {
    if (h[5]) sh[i] = [sh[i][0] + h[5], sh[i][1]]
  })
  const between = ([x, y], [a, b], t) => [x + (a - x) * t, y + (b - y) * t]
  const knees = [],
    ankles = []
  const leg = (i) => {
    const j = ((d) => joint(hipAt[i], feet[i], ...(d > 57 ? [d / 2 + (side ? 0.22 : 0.12), d / 2 + (side ? 0.22 : 0.12)] : [33, 33]), knee[i]))(
        Math.hypot(feet[i][0] - hipAt[i][0], feet[i][1] - hipAt[i][1]),
      ),
      [x, y] = j.end
    return (
      ((ankles[i] = j.end),
      (knees[i] = j.mid),
      bottom === 'pants'
        ? tube([hipAt[i], j.mid, j.end], 15, legColor) +
          (legColor !== INK ? (shoes ? hem(j, 0.86, 13) : '') + soft(between(hipAt[i], j.mid, 0.25), between(hipAt[i], j.mid, 0.8), side ? 0 : i ? 4 : -4) + kneeFold(j, hipAt[i]) : '')
        : tube([hipAt[i], j.mid, j.end], bottom === 'skirt' ? 12 : 13, skin) + (bottom === 'shorts' ? band(hipAt[i], between(hipAt[i], j.mid, 0.95), 17, legColor) : '')) +
      (plaster === i
        ? tube([between(j.mid, j.end, 0.05), j.end, [x + 13 * toes[i], y + 2]], 18, '#fff') +
          [
            [17, 7.5, 4.5],
            [20, 1.5, 6.5],
          ]
            .map(([a, b, w]) => dot([x + a * toes[i], y + b], w + 2.4) + dot([x + a * toes[i], y + b], w - 1, skin))
            .join('') +
          [0.25, 0.5, 0.75]
            .map((t) => {
              const p = between(j.mid, j.end, t)
              return line(`M${pt([p[0] - 6, p[1] - 2])}l12 3.500`, { w: 1.8, stroke: '#a9aeb8' })
            })
            .join('')
        : '')
    )
  }
  const skate = (i) => {
    const j = [knees[i], ankles[i]],
      a = (Math.atan2(j[1][1] - j[0][1], j[1][0] - j[0][0]) * 180) / Math.PI - 90,
      flat = ankles[i][1] >= Math.max(ankles[0][1], ankles[1][1])
    return `<g transform="translate(${pt(j[1])}) rotate(${flat ? 0 : n(a)}) scale(${toes[i]} 1)">${line('M-10 -13H10V-2L18 2Q22 4 21 9H-10Z', { fill: '#fff' })}${line('M-10 -8H10', { w: 2, stroke: '#c6cad1' })}${line('M4 -3l5 -2M6 0l5 -2', { w: 1.8 })}${line('M-10 11H21', { w: 5 })}${[-5, 15].map((x) => `<circle cx="${x}" cy="17" r="5" fill="#f08f7a" stroke="${INK}" stroke-width="3"/>`).join('')}</g>`
  }
  /** The belt of a ssireum wrestler: around the waist and around the thigh that is in front */
  const belt = () => {
    const c = satba,
      pulled = `M${n(hx + 8)} ${n(hy + 10)}L${n(hx + 42)} ${n(hy + 12)}`,
      waist = `M${n(hx - 11 + (sx - hx) * 0.17)} ${n(hy - 5.5)}Q${n(hx)} ${n(hy - 1)} ${n(hx + 42)} ${n(hy - 8)}`,
      p = between(hipAt[1], knees[1], 0.5),
      l = Math.hypot(knees[1][0] - hipAt[1][0], knees[1][1] - hipAt[1][1]) || 1,
      x = (-(knees[1][1] - hipAt[1][1]) / l) * 8.5,
      y = ((knees[1][0] - hipAt[1][0]) / l) * 8.5,
      thigh = `M${pt([p[0] - x, p[1] - y])}L${pt([p[0] + x, p[1] + y])}`
    return [pulled, `M${pt([hx + 9, hy - 3])}L${pt([p[0] + x * 0.6, p[1] + y * 0.6])}`, waist, thigh]
      .map((d) => line(d, { w: 9.5, cap: 'butt' }) + line(d, { w: 4.5, stroke: c, cap: 'butt' }))
      .join('')
  }
  /** A shoe from the cuff down. On the ground it is level, in the air it follows the shin. */
  const shoe = (i) => {
    if (plaster === i || skates || shoes === 'none') return ''
    const nude = shoes === 'bare'
    const [x, y] = ankles[i],
      a = (Math.atan2(y - knees[i][1], x - knees[i][0]) * 180) / Math.PI - 90,
      o = ankles[1 - i],
      drop = o[1] - y,
      behind = side && drop > 1 && drop < 10 && toes[i] * (o[0] - x) > 18 && o[1] > 200,
      turn = heel === i ? 72 : behind ? (Math.asin(Math.min(0.95, (drop + 8.5) / 19.9)) * 180) / Math.PI - 25.3 : y > 192 || Math.abs(a) < 35 ? 0 : a * 0.8
    return `<g transform="translate(${pt([x, y])}) rotate(${n(turn)}) scale(${toes[i]} 1)">${line(nude ? 'M-6.500 -2.500H6.500Q8 1 13 2Q18.500 3.500 18 8.500H-6.500Z' : 'M-7.500 -2.500H7Q8 1 13 2Q18.500 3.500 18 8.500H-7.500Z', { fill: nude ? skin : '#4a4f5a' })}${nude ? line('M12 5v2.500M15 5.500v2', { w: 1.3 }) : line('M-6 5.500H16', { w: 1.6, stroke: '#a9aeb8' })}</g>`
  }
  const soft = (a, b, k) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      x = (-(b[1] - a[1]) / l) * k,
      y = ((b[0] - a[0]) / l) * k
    return line(`M${pt([a[0] + x, a[1] + y])}L${pt([b[0] + x, b[1] + y])}`, { w: 1.8, stroke: tone(legColor), dash: '3 2.6' })
  }
  const kneeFold = (j, h) => {
    if (away(j.mid, h, j.end) > 22) return ''
    const p = j.mid
    return line(`M${pt([p[0] - 3, p[1] + 1])}q3 2.500 5.500 0M${pt([p[0] - 2, p[1] + 6])}q2.500 2 4 -1`, { w: 1.8, stroke: tone(legColor) })
  }
  const hem = (j, t, w) => {
    const p = between(j.mid, j.end, t),
      l = Math.hypot(j.end[0] - j.mid[0], j.end[1] - j.mid[1]),
      nx = -(j.end[1] - j.mid[1]) / l,
      ny = (j.end[0] - j.mid[0]) / l
    return line(`M${pt([p[0] - (nx * w) / 2, p[1] - (ny * w) / 2])}L${pt([p[0] + (nx * w) / 2, p[1] + (ny * w) / 2])}`, { w: 2.4, cap: 'butt' })
  }
  /** A long skirt, down to the ankles */
  const maxi = () => {
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      k = mid(...knees),
      e = mid(...ankles),
      fold = (d) => line(d, { w: 1.8, stroke: tone(legColor) })
    if (k[1] - hy < 20) return tube([[hx, hy + 2], k, [e[0], e[1] - 6]], 23, legColor)
    const xs = [...ankles.map((p) => p[0]), ...knees.map((p) => p[0]), hx],
      l = Math.min(...xs) - 11,
      r2 = Math.max(...xs) + 11,
      y = Math.max(ankles[0][1], ankles[1][1]) - 3,
      top = side ? 13 : 15.5
    return (
      line(
        `M${pt([hx - top, hy - 2])}C${pt([hx - top - 2, hy + 8])} ${pt([l, hy + 16])} ${pt([l, hy + 30])}L${pt([l, y])}Q${pt([(l + r2) / 2, y + 7])} ${pt([r2, y])}L${pt([r2, hy + 30])}C${pt([r2, hy + 16])} ${pt([hx + top + 2, hy + 8])} ${pt([hx + top, hy - 2])}Z`,
        { fill: legColor },
      ) + fold(`M${pt([hx - 6, hy + 12])}L${pt([l + 8, y - 4])}M${pt([hx + 1, hy + 18])}L${pt([(l + r2) / 2, y - 1])}M${pt([hx + 7, hy + 12])}L${pt([r2 - 8, y - 4])}`)
    )
  }
  const skirt = () => {
    const [l, r] = knees[0][0] < knees[1][0] ? knees : [knees[1], knees[0]]
    if (Math.min(l[1], r[1]) - hy < 20)
      return tube(
        [
          [hx, hy + 2],
          [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2 + 1],
        ],
        21,
        legColor,
      )
    return (
      line(`M${pt([hx - 15, hy - 2])}L${pt([l[0] - 13, l[1] + 3])}Q${pt([(l[0] + r[0]) / 2, Math.max(l[1], r[1]) + 9])} ${pt([r[0] + 13, r[1] + 3])}L${pt([hx + 15, hy - 2])}Z`, { fill: legColor }) +
      line(`M${pt([hx - 4, hy + 8])}L${pt([l[0] + 1, l[1]])}M${pt([hx + 5, hy + 8])}L${pt([r[0], r[1]])}`, { w: 2.4, stroke: legColor === INK ? '#5a5a5a' : INK })
    )
  }
  const band = (a, b, w, fill) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      e = [b[0] - ((b[0] - a[0]) / l) * W, b[1] - ((b[1] - a[1]) / l) * W]
    return line(`M${pt(a)}L${pt(b)}`, { w: w + W, cap: 'butt' }) + line(`M${pt(a)}L${pt(e)}`, { w: w - W, stroke: fill, cap: 'butt' })
  }
  const across = (a, b, t, w = 4, half = 6, cap) => {
    const p = between(a, b, t),
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      nx = (-(b[1] - a[1]) / l) * half,
      ny = ((b[0] - a[0]) / l) * half
    return line(`M${pt([p[0] - nx, p[1] - ny])}L${pt([p[0] + nx, p[1] + ny])}`, { w, cap })
  }
  const bones = [0, 1].map((i) => {
    const [gx, gy, ex, ey, front] = hands[i],
      j = front ? { mid: [ex, ey], end: [gx, gy] } : reach(sh[i], [gx, gy], ex === undefined ? undefined : [ex, ey], bend[i])
    return { ...j, front }
  })
  const cloth = wear.arm ? (second ?? wear.arm) : color,
    short = wear.sleeve === 'short',
    sewn = cloth !== color
  const dot = (p, w, c = INK) => line(`M${pt(p)}h.1`, { w, stroke: c })
  const bare = (a, b, w, c) => line(`M${pt(a)}L${pt(b)}`, { w, stroke: c, cap: 'butt' })
  /**
   * The body and the arms share one outline at the shoulder. 'under' puts the ink of the arm behind the body, 'join' paints
   * the arm over the line of the body, and 'over' draws the arm again from below the shoulder, where the armpit begins.
   * 'all' is an arm behind the body, or a sleeve in another color, which is sewn on with a seam.
   */
  const arm = (i, given) => {
    const pass = whole && given !== 'hand' ? ({ under: 'none', join: 'none', over: 'all' }[given] ?? given) : given
    if (pass === 'none') return ''
    const { mid, end, front } = bones[i],
      a = sh[i],
      forward = side && !sewn && top !== 'cardigan' && Math.abs(mid[0] - a[0]) > Math.abs(mid[1] - a[1]) * 0.9,
      // Where the outline of the sleeve begins: under a scarf or a hood, at the front edge of the body when the arm reaches forward, else at the shoulder
      from = between(
        a,
        mid,
        hair === 'hijab' && (!front || !side)
          ? !side && end[1] < a[1]
            ? 0.74
            : 0.55
          : forward
            ? Math.max(0.35, Math.min(0.8, (sx + 17 - a[0]) / (mid[0] - a[0] || 1)))
            : side
              ? wear.hood
                ? 0.34
                : short
                  ? 0.02
                  : 0.16
              : sewn
                ? 0.3
                : 0.34,
      ),
      long = rolled ? 0.42 : forward && short ? 1 : 0.74,
      sleeve = between(a, mid, long),
      raised = sewn && front && end[1] < a[1]
    const turn = (Math.atan2(end[1] - mid[1], end[0] - mid[0]) * 180) / Math.PI
    // A hand that holds another one: a palm with fingers around the other side and the thumb along it
    const fist =
      front === 3 || grips.some((p) => away(p, end, end) < 9)
        ? ''
        : open === i || open === 2
          ? handShape('open', end, turn, glove || skin, side ? false : end[0] < sx)
          : gesture[i]
            ? handShape(
                gesture[i].kind ?? gesture[i],
                end,
                gesture[i].angle ?? turn + (gesture[i].turn ?? 0),
                glove || skin,
                undefined,
                short && !glove ? bare(between(end, mid, Math.min(0.78, 17 / Math.hypot(mid[0] - end[0], mid[1] - end[1]))), end, 9, skin) : '',
              )
            : clasp === i || clasp === 2
              ? `<g transform="translate(${pt(end)}) rotate(${n(turn)})">${line(short ? 'M-8 -6H3.500Q10 -6 10 0T3.500 6H-8' : 'M-8 -7H3.500Q10.500 -7 10.500 0T3.500 7H-8', { fill: skin })}${line('M5.500 -.700h4M5.500 2.700h3.800', { w: 1.8 })}${far[i] ? '' : line('M-4.500 -1.600Q-1.500 -3.900 2.600 -3.700', { w: 1.9 })}</g>`
              : (end[1] > hy - 16 && Math.abs(turn - 90) < 50) || fingers.length
                ? dot(end, 14 + W) + dot(end, 14 - W, glove || skin)
                : handShape(
                    'wrap',
                    end,
                    turn,
                    glove || skin,
                    undefined,
                    short && !glove ? bare(between(end, mid, Math.min(0.78, 17 / Math.hypot(mid[0] - end[0], mid[1] - end[1]))), end, 9, skin) : '',
                  )
    const crease = (p, q2, r, c) => {
      const c0 = [(p[0] + r[0]) / 2 - q2[0], (p[1] + r[1]) / 2 - q2[1]],
        l = Math.hypot(...c0)
      if (l < 9) return ''
      const u = [c0[0] / l, c0[1] / l]
      return line(`M${pt([q2[0] + u[0] * Math.min(9, l * 0.7), q2[1] + u[1] * Math.min(9, l * 0.7)])}l${pt([-u[0] * 4 - u[1] * 1.5, -u[1] * 4 + u[0] * 1.5])}`, { w: 1.8, stroke: tone(c) })
    }
    const along = (t, k, len, w, c) => {
      const p = between(mid, end, t),
        l = Math.hypot(end[0] - mid[0], end[1] - mid[1]) || 1,
        d = [(end[0] - mid[0]) / l, (end[1] - mid[1]) / l]
      return line(`M${pt([p[0] - d[1] * k, p[1] + d[0] * k])}l${pt([d[0] * len, d[1] * len])}`, { w, stroke: c })
    }
    const trim =
      (short ? across(a, mid, long - 0.12, 1.8).replace(INK, tone(cloth)) : crease(a, mid, end, cloth)) +
      (wear.rib && (!front || side) ? across(mid, end, 0.55, 2.2) + [-3, 0, 3].map((k) => along(0.64, k, 3.5, 1.6, tone(cloth))).join('') : '') +
      (wear.buttons && (!front || side) ? along(0.42, 2.5, 0.1, 3, INK) + along(0.55, 2.5, 0.1, 3, INK) : '')
    const cuffs =
      (wear.cuff ? band(between(mid, end, 0.62), between(mid, end, 0.92), 14, wear.cuff) + across(mid, end, 0.62, 2.2) : '') +
      (wear.bands ? (across(a, mid, 0.62, 4, 5.6, 'butt') + (front && !side ? '' : across(mid, end, 0.5, 4, 5.6, 'butt'))).replaceAll(INK, second ?? INK) : '')
    if (pass === 'hand') return fist
    if (pass === 'under') return short ? dot(a, 19) + bare(a, sleeve, 19, INK) : tube([a, mid, end], 14, cloth)
    if (pass === 'join') return sewn ? '' : short ? dot(a, 13, cloth) + bare(a, between(a, mid, 0.6), 13, cloth) : dot(a, 11, cloth) + bare(a, between(a, mid, 0.6), 11, cloth)
    if (pass === 'all')
      return (
        (short ? tube([a, mid, end], 12, skin) + dot(a, 19) + dot(a, 13, cloth) + band(a, sleeve, 16, cloth) : tube([a, mid, end], 14, cloth)) +
        (whole && !far[i]
          ? ((id) =>
              `<clipPath id="${id}"><path d="M${n(sx - neckAt)} ${n(sy - 7)}C${n(sx - neckAt - 5)} ${n(sy - 5)} ${n(sx - top0)} ${n(sy - 4)} ${n(sx - top0)} ${n(sy + 10)}L${n(hx - half[1])} ${n(hy + 5)}H${n(hx + half[1])}L${n(sx + top0)} ${n(sy + 10)}C${n(sx + top0)} ${n(sy - 4)} ${n(sx + neckAt + 5)} ${n(sy - 5)} ${n(sx + neckAt)} ${n(sy - 7)}Z"/></clipPath><g clip-path="url(#${id})">${line(`M${pt([a[0] - ((mid[0] - a[0]) / Math.hypot(mid[0] - a[0], mid[1] - a[1])) * 7, a[1] - ((mid[1] - a[1]) / Math.hypot(mid[0] - a[0], mid[1] - a[1])) * 7])}L${pt(between(a, mid, 0.05))}`, { w: short ? 12.6 : 10.6, stroke: cloth })}</g>`)(
              `body${[at, sx, sy, hx, hy].map((v) => Math.round(v * 10)).join('_')}`,
            ) +
            (side
              ? line(
                  `M${n(sx - neckAt)} ${n(sy - 7)}C${n(sx - neckAt - 5)} ${n(sy - 5)} ${n(sx - top0)} ${n(sy - 4)} ${n(sx - top0)} ${n(sy + 10)}L${n(sx - top0 + (hx - half[1] - sx + top0) * 0.35)} ${n(sy + 10 + (hy + 5 - sy - 10) * 0.35)}`,
                )
              : '')
          : '') +
        cuffs +
        trim +
        fist
      )
    return (
      (raised ? armhole(from, mid) : '') +
      (short
        ? tube([between(a, mid, forward ? 0.93 : 0.6), mid, end], 12, skin, 'butt') + band(from, sleeve, 16, cloth) + blend(from, mid, 13) + [1, -1].map((k) => edge(from, mid, 8 * k, end)).join('')
        : tube([from, mid, end], 14, cloth, 'butt') + blend(from, mid, 11) + [1, -1].map((k) => edge(from, mid, 7 * k, end)).join('')) +
      (sewn ? armhole(from, mid, raised && end) : '') +
      (short ? '' : elbow(from, mid, end)) +
      (forward ? armpit(a, from, mid) : '') +
      cuffs +
      trim +
      fist
    )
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
  const armpit = (a, b, m) => {
    const l = Math.hypot(m[0] - a[0], m[1] - a[1]) || 1,
      d = [(m[0] - a[0]) / l, (m[1] - a[1]) / l],
      h = short ? 8 : 7,
      s = between(a, b, 0.45)
    return line(`M${pt([s[0] - d[1] * h, s[1] + d[0] * h])}L${pt([b[0] - d[1] * h, b[1] + d[0] * h])}`)
  }
  /** The edge of a vest around a sleeve. With a raised forearm in front of it, only the part that stays visible. */
  const armhole = (a, b, end) => {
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
  const away = ([x, y], [a, b], [c, d]) => {
    const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)))
    return Math.hypot(x - a - (c - a) * t, y - b - (d - b) * t)
  }
  const edge = (a, b, k, end) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      p = [a[0] - ((b[1] - a[1]) / l) * k, a[1] + ((b[0] - a[0]) / l) * k]
    return away(p, b, end) < 7 ? '' : dot(p, W)
  }
  const blend = (a, b, w) => bare(between(a, b, -0.12), between(a, b, 0.1), w - 0.2, cloth)
  const [top0, hem0] = half,
    neckAt = side ? 7 : 9,
    torso = line(
      `M${n(sx - neckAt)} ${n(sy - 7)}C${n(sx - neckAt - 5)} ${n(sy - 5)} ${n(sx - top0)} ${n(sy - 4)} ${n(sx - top0)} ${n(sy + 10)}L${n(hx - hem0)} ${n(hy + 5)}H${n(hx + hem0)}L${n(sx + top0)} ${n(sy + 10)}C${n(sx + top0)} ${n(sy - 4)} ${n(sx + neckAt + 5)} ${n(sy - 5)} ${n(sx + neckAt)} ${n(sy - 7)}Z`,
      { fill: color },
    )
  const spot = (u, v) => pt([sx + ((hx - sx) * v) / 60 + u, sy + v]),
    details = side ? sides[top](spot, C[accent] ?? accent, color, second, !far[0] && bones[0].front !== 3 && hands[0][0] > 10 && hands[0][1] < 118) : wear.on(spot, color, C[accent] ?? accent, second)
  const [back, front] = hairs(dye, side)[hair],
    eyes = eye(-7, -1) + eye(7, -1)
  const gaze = Math.min(up + 1.5, hair === 'hijab' ? 2 : specs ? 1.5 : hasBeard ? 1.8 : hair === 'cap' ? 4 : 3.2) // Looking down must not push the mouth off the chin
  const head = `<g transform="translate(${n(cx)} ${n(cy)})${tilt ? ` rotate(${tilt})` : ''}"><circle r="21" fill="${skin}" stroke="${INK}" stroke-width="${W}"/>${front}<g transform="translate(${look} ${gaze})">${hasBeard ? beard(dye, skin, look, gaze) : ''}${specs ? glasses : ''}${(faces[face] ?? (() => ''))({ eyes, mouth: (m) => (specs ? `<g transform="translate(0 2.600)">${m}</g>` : m), brow: (b) => `<g transform="translate(0 ${specs ? -2 : ({ curly: 3, messy: 2.6, pomp: 2.2 }[hair] ?? (['fringe', 'bangs', 'side', 'short', 'beanie', 'cap'].includes(hair) ? 1.8 : 0.8))})">${b}</g>` })}</g></g>`
  const neck =
    (wear.hood && !side
      ? line(`M${pt([sx - 16, sy + 1])}C${pt([sx - 23, sy - 10])} ${pt([sx - 14, sy - 19])} ${pt([sx, sy - 19])}S${pt([sx + 23, sy - 10])} ${pt([sx + 16, sy + 1])}Z`, { fill: tone(color) })
      : '') +
    tube(
      [
        [sx, sy - 4],
        [cx, cy + 16],
      ],
      11,
      wear.neck ? color : skin,
    )
  /** Sitting on the floor with crossed legs, seen from the front */
  const crossed = () =>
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
          ) + `<ellipse cx="${n(hx - k * 23)}" cy="${n(hy + 33)}" rx="9" ry="6.500" fill="#c6cad1" stroke="${INK}" stroke-width="${W}"/>`,
      )
      .join('')
  /** Sitting on a sofa, seen from the front: short thighs, then the shins */
  const seated = () => {
    const bare = bottom === 'shorts',
      shin = bare ? skin : legColor,
      ks = [-1, 1],
      lower = (k) => `M${n(hx + k * 16.5)} ${n(hy + 13)}L${n(hx + k * 15.5)} ${floor - 9}`,
      upper = (k) => `M${n(hx + k * 8)} ${n(hy - 2)}L${n(hx + k * 16.5)} ${n(hy + 13)}`,
      both = (f, w, c) => ks.map((k) => line(f(k), { w, stroke: c })).join('')
    const foot = (k) =>
      shoes === 'none'
        ? ''
        : line(`M${n(hx + k * 17 - 9.5)} ${floor + 7}V${floor}Q${n(hx + k * 17 - 9)} ${floor - 9} ${n(hx + k * 17)} ${floor - 9}T${n(hx + k * 17 + 9.5)} ${floor}V${floor + 7}Z`, { fill: '#4a4f5a' }) +
          line(`M${n(hx + k * 17 - 7)} ${floor + 3.5}h14`, { w: 1.6, stroke: '#a9aeb8' })
    return (
      both(lower, bare ? 16 : 18, INK) +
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
      both(upper, 18, INK) +
      both(upper, 12, legColor) +
      (bare ? '' : both(lower, 12, legColor) + ks.map((k) => line(`M${n(hx + k * 15.5 - 8)} ${floor - 6}h16`, { w: 2.6 })).join('')) +
      ks.map(foot).join('') +
      ks.map((k) => line(`M${n(hx + k * 16.5 - 5)} ${n(hy + 17)}q5 3.500 10 0`, { w: 1.8, stroke: tone(legColor) })).join('')
    )
  }
  const near = () =>
    fingers.map((q) => bar(...q.slice(0, 4), q[4] ?? 7, skin)).join('') +
    [0, 1].map((i) => (far[i] ? '' : arm(i, 'over'))).join('') +
    (top1 ? arm(1, 'hand') : '') +
    over +
    grips.map((p) => (p[2] ? handShape(p[2].kind, [p[0], p[1]], p[2].angle, skin) : dot(p, 14 + W) + dot(p, 14 - W, skin))).join('')
  const armsUp = !side && bones.every((b) => b.mid[1] < sy + 4),
    back0 = `<g transform="translate(${n(cx)} ${n(cy)})${tilt ? ` rotate(${tilt})` : ''}${armsUp ? ' scale(.96 .74)' : ''}">${back}</g>`,
    body =
      part === 'grips'
        ? grips.map((p) => (p[2] ? handShape(p[2].kind, [p[0], p[1]], p[2].angle, skin) : dot(p, 14 + W) + dot(p, 14 - W, skin))).join('')
        : part === 'arms'
          ? near()
          : part === 'head'
            ? back0 + neck + head
            : behind +
              back0 +
              [0, 1].map((i) => arm(i, far[i] ? 'all' : 'under')).join('') +
              (legs === 'cross'
                ? crossed()
                : legs === 'sit'
                  ? ''
                  : legs
                    ? ((l) =>
                        shoes === 'bare'
                          ? [0, 1]
                              .map((i) => {
                                const [x, y] = ankles[i],
                                  d = toes[i],
                                  foot = `M${n(x)} ${n(y + 2.6)}L${n(x + 11 * d)} ${n(y + 3)}`
                                return (
                                  line(foot, { w: 11.5 }) +
                                  l[i] +
                                  line(foot, { w: 5.5, stroke: skin }) +
                                  line(`M${n(x)} ${n(y)}h.1`, { w: 9.6, stroke: skin }) +
                                  line(`M${n(x + 10 * d)} ${n(y + 4)}v3M${n(x + 13.5 * d)} ${n(y + 4)}v2.500`, { w: 1.3 })
                                )
                              })
                              .join('')
                          : l.join('') + (skates ? skate(1) + skate(0) : shoe(0) + shoe(1)))([leg(0), leg(1)]) +
                      (bottom === 'shorts' && !side
                        ? line(`M${n(hx - 6)} ${n(hy + 7)}H${n(hx + 6)}`, { w: 11, stroke: legColor }) +
                          line(`M${n(hx - 9)} ${n(hy + 13.5)}Q${n(hx)} ${n(hy + 11)} ${n(hx + 9)} ${n(hy + 13.5)}`, { w: 3 })
                        : '') +
                      (bottom === 'skirt' ? skirt() : bottom === 'maxi' ? maxi() : '')
                    : '') +
              (legs === 'sit' ? seated() : '') +
              neck +
              torso +
              [0, 1].map((i) => (far[i] ? '' : arm(i, 'join'))).join('') +
              details +
              (satba
                ? line(`M${n(hx - 3)} ${n(hy + 10.6)}H${n(hx + 6)}`, { w: 8, stroke: legColor, cap: 'butt' }) +
                  line(`M${n(hx - 1)} ${n(hy + 12)}L${n(hx + 6)} ${n(hy + 13)}`, { w: 9, stroke: legColor }) +
                  belt()
                : '') +
              (face === 'none' ? '' : head) +
              held
  return `<g transform="translate(${at} 0)${flip ? ' scale(-1 1)' : ''}">${body}${part === 'all' ? near() : ''}</g>`
}
const w = { fill: '#fff' }
export const WOOD = '#cf9a62',
  LIGHT = '#ecc793',
  SEAT = '#a9c49d',
  STEEL = '#c6cad1'
/** A bar with an outline, for legs, rails and poles */
export const bar = (x1, y1, x2, y2, thick, c) => line(`M${x1} ${y1}L${x2} ${y2}`, { w: thick + W }) + line(`M${x1} ${y1}L${x2} ${y2}`, { w: thick - W, stroke: c })
export const prop = {
  thought: (x, y, s = '') =>
    `<g transform="translate(${x} ${y})"><circle cx="-24" cy="27" r="3" fill="#fff" stroke="${INK}" stroke-width="${W}"/><circle cx="-16" cy="18" r="4.500" fill="#fff" stroke="${INK}" stroke-width="${W}"/>${line('M-12 9C-23 5 -20 -9 -9 -9C-6 -19 9 -19 13 -11C25 -13 28 3 18 7C14 13 -4 14 -12 9Z', w)}${s}</g>`,
  speech: (x, y, s = '', c = '#fff') => `<g transform="translate(${x} ${y})">${line('M-18 -15H18Q24 -15 24 -9V7Q24 13 18 13H-4L-14 22V13H-18Q-24 13 -24 7V-9Q-24 -15 -18 -15Z', { fill: c })}${s}</g>`,
  /** Right above a head whose middle is at x */
  thinks: (x) =>
    `<g transform="translate(${x} 0)"><circle cy="-1" r="3" fill="#fff" stroke="${INK}" stroke-width="${W}"/><circle cy="-13" r="4.500" fill="#fff" stroke="${INK}" stroke-width="${W}"/>${line('M-14 -28C-26 -31 -24 -46 -12 -46C-8 -57 9 -57 13 -48C26 -50 29 -33 18 -29C13 -22 -6 -21 -14 -28Z', w)}${line('M-9 -38h.1M1 -38h.1M11 -38h.1', { w: 5 })}</g>`,
  speaks: (x) =>
    `<g transform="translate(${x} 0)">${line('M-20 -42H20Q26 -42 26 -36V-20Q26 -14 20 -14H6L0 -3L-6 -14H-20Q-26 -14 -26 -20V-36Q-26 -42 -20 -42Z', w)}${line('M-10 -28h.1M0 -28h.1M10 -28h.1', { w: 5 })}</g>`,
  /** An arrow along a curve; the head follows its direction */
  arrow: (x0, y0, cx, cy, x1, y1, w = 3.4) => {
    const l = Math.hypot(x1 - cx, y1 - cy) || 1,
      u = (x1 - cx) / l,
      v = (y1 - cy) / l,
      q = (a, b) => `${n(x1 - u * a - v * b)} ${n(y1 - v * a + u * b)}`
    return line(`M${x0} ${y0}Q${cx} ${cy} ${q(8, 0)}`, { w }) + line(`M${n(x1)} ${n(y1)}L${q(12, 6)}L${q(12, -6)}Z`, { w: 2.4, fill: INK })
  },
  dots: line('M-8 -1h.1M2 -1h.1M12 -1h.1', { w: 5 }),
  q: (x, y) => line(`M${x - 7} ${y - 8}q0 -8 7 -8t7 7q0 5 -7 9v5M${x} ${y + 14}v.1`, { w: 4 }),
  bang: (x, y) => line(`M${x} ${y - 14}v16M${x} ${y + 11}v.1`, { w: 4 }),
  bulb: (x, y) =>
    line(`M${x - 6} ${y + 12}V${y + 8}C${x - 22} ${y - 6} ${x - 10} ${y - 22} ${x} ${y - 22}S${x + 22} ${y - 6} ${x + 6} ${y + 8}V${y + 12}ZM${x - 4} ${y + 18}h8`, { fill: C.yellow }) +
    line(`M${x - 26} ${y - 10}h-6M${x + 26} ${y - 10}h6M${x} ${y - 31}v-5M${x - 19} ${y - 27}l-4 -4M${x + 19} ${y - 27}l4 -4`),
  laptop: (x, y) =>
    line(`M${x + 1} ${y - 1}l8 -27q.6 -2 2.600 -2h30q2.600 0 2 2.400l-7.400 26.600z`, { fill: STEEL }) +
    line(`M${x + 7} ${y - 4}l6 -20h26l-5.500 20z`, { fill: '#fff', w: 2 }) +
    bar(x - 21, y, x + 36, y, 6, STEEL),
  /** A phone seen from behind: the person holding it sees the screen, we see the case and the lenses */
  phone: (x, y) =>
    line(`M${x - 5} ${y - 16}h10q3 0 3 3v24q0 3 -3 3h-10q-3 0 -3 -3v-24q0 -3 3 -3z`, { fill: '#7f8794' }) +
    line(`M${x - 5.5} ${y - 13.5}h5q1 0 1 1v6q0 1 -1 1h-5z`, { fill: '#5d636f', w: 1.4 }) +
    `<circle cx="${x - 3}" cy="${y - 9.8}" r="1.300" fill="#fff"/><circle cx="${x + 3.6}" cy="${y - 11.5}" r="1.100" fill="${C.yellow}"/>` +
    line(`M${x - 1.5} ${y + 3}h3`, { w: 2, stroke: STEEL }),
  /** A phone turned toward the person on its left: we see its edge and the lit screen */
  mobile: (x, y) =>
    line(`M${x - 4} ${y - 14}L${x + 4} ${y - 17}Q${x + 6} ${y - 17} ${x + 6} ${y - 15}V${y + 12}Q${x + 6} ${y + 14} ${x + 4} ${y + 14.5}L${x - 4} ${y + 17}Z`, { fill: '#7f8794' }) +
    line(`M${x - 1.4} ${y - 11}V${y + 11.5}`, { w: 3, stroke: '#8fc1ff' }),
  book: (x, y) =>
    line(`M${x} ${y + 17}H${x - 27}V${y - 9}H${x + 27}V${y + 17}Z`, { fill: '#a8505f' }) +
    line(`M${x} ${y - 10}q-12 -8 -24 -2v24q12 -5 24 2q12 -7 24 -2v-24q-12 -6 -24 2z`, w) +
    line(`M${x} ${y - 10}v24`) +
    line(`M${x - 19} ${y - 7}q7 -3 14 1M${x - 19} ${y - 1}q7 -3 14 1M${x + 5} ${y - 6}q7 -4 14 -1M${x + 5} ${y}q7 -4 14 -1`, { w: 1.7, stroke: '#8d939e' }),
  box: (x, y, s = 44) => line(`M${x - s / 2} ${y - s / 2}h${s}v${s * 0.85}h${-s}z`, { fill: C.yellow }) + line(`M${x - 6} ${y - s / 2}v12h12v-12`),
  board: (x, y) =>
    bar(x + 32, y + 54, x + 32, 202, 5, STEEL) +
    bar(x + 13, y + 54, x + 7, 208, 6, STEEL) +
    bar(x + 51, y + 54, x + 57, 208, 6, STEEL) +
    line(`M${x - 3} ${y - 3}h70v58h-70z`, { fill: STEEL }) +
    line(`M${x + 2} ${y + 2}h60v48h-60z`, { fill: '#fff', w: 2.2 }) +
    line(`M${x + 8} ${y + 42}h48`, { w: 2 }) +
    [
      [12, 10, C.blue],
      [24, 18, C.green],
      [36, 14, C.yellow],
      [48, 26, '#f08f7a'],
    ]
      .map(([a, h, c]) => line(`M${x + a - 3} ${y + 42}v${0 - h}h8v${h}z`, { fill: c, w: 2 }))
      .join(''),
  glass: (x, y) =>
    bar(x + 1, y + 1, x + 16, y + 21, 6.5, '#a8505f') +
    `<circle cx="${x - 9}" cy="${y - 11}" r="14" fill="${C.blue}" stroke="${INK}" stroke-width="${W}"/>` +
    line(`M${x - 16} ${y - 15}q2 -5 7 -6`, { w: 2.4, stroke: '#fff' }),
  clock: (x, y) =>
    `<circle cx="${x}" cy="${y}" r="18" fill="#f08f7a" stroke="${INK}" stroke-width="${W}"/><circle cx="${x}" cy="${y}" r="13" fill="#fff" stroke="${INK}" stroke-width="2"/>` +
    line(`M${x} ${y - 10}v1.500M${x} ${y + 8.5}v1.500M${x - 10} ${y}h1.500M${x + 8.5} ${y}h1.500`, { w: 1.8 }) +
    line(`M${x} ${y - 6.5}v6.500l5 3`, { w: 2.4 }),
  heart: (x, y, c = C.pink) => line(`M${x} ${y + 11}C${x - 24} ${y - 4} ${x - 11} ${y - 18} ${x} ${y - 7}C${x + 11} ${y - 18} ${x + 24} ${y - 4} ${x} ${y + 11}Z`, { fill: c }),
  cart: (x, y) =>
    line(`M${x - 9} ${y - 70}q2 -12 11 -11t9 11M${x + 13} ${y - 68}l5 -17q8 -2 9 3l-4 14`, { fill: C.green }) +
    line(`M${x - 2} ${y - 68}l3 -19q5 -4 9 0l3 19`, { fill: '#ecc793' }) +
    line(`M${x - 25} ${y - 72}H${x + 38}L${x + 29} ${y - 26}H${x - 14}Z`, { fill: '#eceef1' }) +
    line(`M${x - 22} ${y - 57}H${x + 35}M${x - 19} ${y - 42}H${x + 32}M${x - 11} ${y - 71}L${x - 4} ${y - 27}M${x + 5} ${y - 71}V${y - 27}M${x + 21} ${y - 71}L${x + 14} ${y - 27}`, {
      w: 1.7,
      stroke: '#8d939e',
    }) +
    line(`M${x - 36} ${y - 82}h10l15 62h42`) +
    bar(x - 41, y - 82, x - 25, y - 82, 7, '#f08f7a') +
    [x - 8, x + 24]
      .map(
        (c) =>
          line(`M${c} ${y - 19}v6`, { w: 4 }) + `<circle cx="${c}" cy="${y - 6}" r="6.500" fill="#5d636f" stroke="${INK}" stroke-width="${W}"/><circle cx="${c}" cy="${y - 6}" r="1.800" fill="#fff"/>`,
      )
      .join(''),
  grip: (...at) => at.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="${skinNow}" stroke="${INK}" stroke-width="${W}"/>`).join(''),
  paper: (x, y) => line(`M${x - 9} ${y - 7}h22l-4 14h-22z`, w),
  cup: (x, y) => line(`M${x + 6} ${y - 5}q8 0 7 5q-1 4 -7 3`, { w: 3 }) + line(`M${x - 7} ${y - 9}h14v12q0 3 -3 3h-8q-3 0 -3 -3z`, { fill: C.pink }),
  /** A desk from the side: a thick top, a leg near the person and drawers at the far end */
  desk: (x, y, l) =>
    bar(x + 27, y + 8, x + 27, 210, 8, WOOD) +
    line(`M${x + l - 36} ${y + 6}H${x + l - 3}V212H${x + l - 36}Z`, { fill: WOOD }) +
    [0, 1, 2].map((i) => line(`M${x + l - 31} ${y + 13 + i * 19}h23v14h-23z`, { fill: LIGHT, w: 2.2 }) + line(`M${x + l - 23} ${y + 20 + i * 19}h7`, { w: 2.6 })).join('') +
    line(`M${x - 1} ${y}H${x + l + 2}V${y + 8}H${x - 1}Z`, { fill: LIGHT }) +
    line(`M${x + 8} ${y + 4.2}h${l * 0.35}`, { w: 1.6, stroke: WOOD }),
  /** A puppy looking right, its paws on the floor at y = 210. The collar is at (x + 53, 172). */
  puppy: (x, leap) => {
    const coat = '#d9a066',
      dark = '#a86f3d',
      cream = '#fff1d6',
      leg = (a, c) => {
        if (leap) {
          const d = a > 30 ? 17 : -17
          return (
            line(`M${a} 186L${a + d} 197`, { w: 11 }) +
            line(`M${a} 186L${a + d} 197`, { w: 5, stroke: c }) +
            line(`M${a + d} 197l${d * 0.3} 2.500`, { w: 9 }) +
            line(`M${a + d} 197l${d * 0.3} 2.500`, { w: 3.6, stroke: cream })
          )
        }
        return line(`M${a} 188V204`, { w: 11 }) + line(`M${a} 188V204`, { w: 5, stroke: c }) + line(`M${a - 3} 206.500h8`, { w: 9 }) + line(`M${a - 2.5} 206h7`, { w: 3.6, stroke: cream })
      }
    return (
      `<g transform="translate(${x} 0)">${line('M12 178Q-2 174 2 157', { w: 10 })}${line('M12 178Q-2 174 2 157', { w: 4.2, stroke: coat })}${leg(21, dark)}${leg(43, dark)}${line('M9 184Q8 170 24 169H40Q48 169 50 160L64 172Q59 180 56 186Q53 197 41 196H22Q10 196 9 184Z', { fill: coat })}${line('M24 194.500Q34 189 45 194.500', { w: 2, stroke: cream })}${line('M20 171Q26 180 36 171Z', { fill: dark, w: 2 })}${leg(14, coat)}${leg(50, coat)}` +
      line('M45 166Q54 176 66 173', { w: 8 }) +
      line('M45 166Q54 176 66 173', { w: 3.4, stroke: '#f08f7a' }) +
      `<circle cx="56" cy="178" r="3.200" fill="${C.yellow}" stroke="${INK}" stroke-width="2"/>` +
      line('M42 154Q42 138 58 138Q71 138 73 150Q84 151 84 159Q84 168 72 168Q66 171 58 170Q42 168 42 154Z', { fill: coat }) +
      line('M66 157Q72 150 80 152Q85 155 83 161Q80 167.500 71 167Q64 164 66 157Z', { fill: cream, stroke: cream, w: 1 }) +
      line('M70 162Q75 166 81 161M72 163.500Q73 171 77 170T78.500 163', { w: 2, fill: '#f08f7a' }) +
      `<ellipse cx="81" cy="153" rx="4" ry="3.200" fill="${INK}"/><circle cx="66" cy="151" r="2.600" fill="${INK}"/><circle cx="66.900" cy="150.100" r=".9" fill="#fff"/>` +
      line('M53 141Q41 139 39 151Q38 164 46 165Q54 162 55 149Z', { fill: dark }) +
      '</g>'
    )
  },
  /** A hard case on wheels, tilted toward the hand that pulls it. The grip is at (x + 32, 127). */
  suitcase: (x) =>
    `<g transform="translate(${x} 205) rotate(22)">${line('M-7 -58V-86M7 -58V-86', { w: 6 })}${line('M-7 -58V-85M7 -58V-85', { w: 2, stroke: STEEL })}${line('M-9 -87H9', { w: 8 })}${line('M-13 -5v5M13 -5v5', { w: 5 })}<circle cx="-13" cy="2" r="4.500" fill="#5d636f" stroke="${INK}" stroke-width="2.600"/><circle cx="13" cy="2" r="4.500" fill="#5d636f" stroke="${INK}" stroke-width="2.600"/>${line('M-13 -60H13Q20 -60 20 -53V-13Q20 -6 13 -6H-13Q-20 -6 -20 -13V-53Q-20 -60 -13 -60Z', { fill: '#7fa3dc' })}${line('M-11 -53V-13M-3.700 -53V-13M3.700 -53V-13M11 -53V-13', { w: 2, stroke: '#5a7fbd' })}${line('M-19 -48V-53Q-19 -59 -13 -59H-9L-19 -48ZM19 -48V-53Q19 -59 13 -59H9ZM-19 -18V-13Q-19 -7 -13 -7H-9ZM19 -18V-13Q19 -7 13 -7H9Z', { fill: '#4a6291', w: 1.6 })}${line('M-6 -60v-4h12v4', { w: 2.6 })}${line('M-7 -37h14v9h-14z', { fill: C.yellow, w: 2 })}</g>`,
  /** A bicycle wheel */
  wheel: (x, y, r) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="7"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#5d636f" stroke-width="2.200"/>` +
    [0, 30, 60, 90, 120, 150]
      .map((a) => {
        const c = Math.cos((a * Math.PI) / 180) * (r - 4),
          d = Math.sin((a * Math.PI) / 180) * (r - 4)
        return line(`M${n(x - c)} ${n(y - d)}L${n(x + c)} ${n(y + d)}`, { w: 1.3, stroke: '#8d939e' })
      })
      .join('') +
    `<circle cx="${x}" cy="${y}" r="4" fill="${STEEL}" stroke="${INK}" stroke-width="2.400"/>`,
  /** A chair from the side: a padded back that leans a little, a cushion and four legs */
  chair: (x, y) =>
    bar(x + 12, y + 10, x + 16, 210, 7, WOOD) +
    bar(x - 15, y + 10, x - 21, 210, 7, WOOD) +
    bar(x - 16, y + 28, x + 12, y + 28, 5, WOOD) +
    line(`M${x - 19} ${y + 6}L${x - 25} ${y - 46}Q${x - 26} ${y - 54} ${x - 31} ${y - 53}Q${x - 36} ${y - 52} ${x - 35} ${y - 45}L${x - 29} ${y + 8}Z`, { fill: SEAT }) +
    line(`M${x - 30} ${y - 42}L${x - 25} ${y - 2}`, { w: 1.8, stroke: '#7f9c74' }) +
    line(`M${x - 26} ${y}H${x + 15}Q${x + 21} ${y} ${x + 21} ${y + 5}T${x + 15} ${y + 10}H${x - 26}Q${x - 31} ${y + 10} ${x - 31} ${y + 5}T${x - 26} ${y}Z`, { fill: SEAT }) +
    line(`M${x - 20} ${y + 6.5}H${x + 12}`, { w: 1.8, stroke: '#7f9c74' }),
  /** A table from the front, for people sitting behind it */
  table: (half) =>
    bar(-half + 17, 164, -half + 13, 210, 9, WOOD) +
    bar(half - 17, 164, half - 13, 210, 9, WOOD) +
    line(`M${-half + 10} 160H${half - 10}V172H${-half + 10}Z`, { fill: WOOD }) +
    line(`M${-half + 12} 134H${half - 12}L${half} 156H${-half}Z`, { fill: LIGHT }) +
    line(`M${-half} 156H${half}V164H${-half}Z`, { fill: WOOD }) +
    line(`M${-half + 22} 141H${-half * 0.45}M${half * 0.5} 150H${half - 14}M${-half + 16} 151h14`, { w: 1.7, stroke: WOOD }) +
    line(`M${-half + 24} 172H${half - 24}V205H${-half + 24}Z`, { fill: LIGHT }) +
    line(`M${-half + 31} 179H${half - 31}V198H${-half + 31}Z`, { w: 1.8, stroke: WOOD }),
  /** A keyboard seen from the side, lying on a desk whose top is at y */
  keys: (x, y, l = 30) => line(`M${x} ${y - 5}h${l}l2 4h${-l - 4}z`, { fill: STEEL, w: 2.2 }),
  pen: (x1, y1, x2, y2, c = '#f08f7a') => bar(x1, y1, x2, y2, 4.4, c),
  /** A small table from the side */
  stand: (x, y, l) =>
    bar(x + 9, y + 8, x + 6, 210, 8, WOOD) +
    bar(x + l - 9, y + 8, x + l - 6, 210, 8, WOOD) +
    line(`M${x + 8} ${y + 7}H${x + l - 8}V${y + 17}H${x + 8}Z`, { fill: WOOD }) +
    line(`M${x} ${y}H${x + l}V${y + 8}H${x}Z`, { fill: LIGHT }),
  /** A shop counter with panels, a worktop and a plinth */
  counter: (x, l) =>
    line(`M${x + 7} 134h${l - 14}v76h${14 - l}z`, { fill: LIGHT }) +
    [0, 1]
      .map((i) => {
        const pw = (l - 14 - 24) / 2
        return line(`M${x + 7 + 8 + i * (pw + 8)} 144h${pw}v50h${-pw}z`, { fill: '#f8ead6', w: 2.2 })
      })
      .join('') +
    line(`M${x + 7} 203h${l - 14}v12h${14 - l}z`, { fill: WOOD }) +
    line(`M${x} 125h${l}v10h${-l}z`, { fill: WOOD }),
  /** A screen on a foot. What it shows is drawn from (x, 84) to (x + 58, 128). */
  screen: (x, on = '') =>
    line(`M${x + 25} 130h8v9h-8z`, { fill: STEEL, w: 2.4 }) +
    bar(x + 15, 141, x + 43, 141, 5, STEEL) +
    line(`M${x - 4} 80h66q2 0 2 2v48q0 2 -2 2h-66q-2 0 -2 -2v-48q0 -2 2 -2z`, { fill: '#5d636f' }) +
    line(`M${x} 84h58v44h-58z`, { fill: '#fff', w: 2 }) +
    on,
  motion: (x, y) => line(`M${x} ${y}h-14M${x + 3} ${y + 14}h-20M${x} ${y + 28}h-12`),
  sweat: (x, y) => line(`M${x} ${y}q-10 13 0 17q10 -4 0 -17z`, { fill: C.blue }),
  steam: (x, y) => line(`M${x} ${y}q-4 -5 0 -9t0 -9M${x + 10} ${y}q-4 -5 0 -9t0 -9`),
}
