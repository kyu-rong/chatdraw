import { palette } from '../colors/palette.mjs'
import { clothes, colors, hairColors, skins } from '../colors/semantic.mjs'
import { lookOf } from '../cast.mjs'
import { hairs } from '../clothes/hair.mjs'
import { tops } from '../clothes/tops.mjs'

import { faces } from './faces.mjs'
import { HANDS } from './hands.mjs'
import { joint, reach } from './limbs.mjs'
/** Everything that a scene can say about a person, and what holds when it does not. */
const DEFAULTS = {
  /** Who it is: a name from the `people` of the scene */
  who: undefined,
  // Where they stand
  at: 0,
  flip: false,
  side: false,
  hip: [0, 142],
  lean: 0,
  /** 'all', 'body', 'arms', 'grips' or 'head', to put a thing between the parts */
  part: 'all',
  // Arms. A hand is [x, y], then where the elbow points, then 1 when the arm is in front of the body
  bend: [1, -1],
  far: [false, false],
  gesture: [],
  open: -1,
  clasp: -1,
  grips: [],
  fingers: [],
  glove: '',
  rolled: false,
  whole: false,
  top1: false,
  // Legs: true, false, 'sit' or 'cross'
  legs: true,
  feet: [
    [-12, 206],
    [12, 206],
  ],
  knee: [1, -1],
  toes: [-1, 1],
  heel: -1,
  floor: 205,
  shoes: '',
  skates: false,
  plaster: -1,
  // Head. `hat` is 'cap', or true when the scene draws the hat itself
  hat: false,
  face: 'calm',
  nod: [0, 0],
  look: 0,
  up: 0,
  tilt: 0,
  // Things: behind the person, in the hands, over everything
  behind: '',
  held: '',
  over: '',
  // Looks. The cast sets these; a scene changes them with `must`
  skin: skins.pale,
  hair: 'short',
  dye: hairColors.black,
  specs: false,
  beard: false,
  top: 'sweater',
  shirt: clothes.sky,
  second: undefined,
  accent: palette.yellow100,
  bottom: 'pants',
  pants: colors.outline,
  satba: '',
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
const known = (what, name, list) => {
  if (!list[name]) throw Error(`No ${what} '${name}': ${Object.keys(list).join(' ')}`)
}
/** Works out where every joint is and which clothes are worn. The other files only draw the result. */
export function figure(given) {
  const pose = rested(given)
  const p = { ...DEFAULTS }
  if (['skin', 'dye', 'beard'].some((key) => pose.must?.[key])) throw new Error('A scene cannot change who someone is. Put the skin, the beard and the color of the hair in its `looks`.')
  for (const from of [pose, lookOf(pose.who), pose.must ?? {}]) for (const key in from) if (from[key] !== undefined) p[key] = from[key]
  known('top', p.top, tops)
  known('hair', p.hair, hairs)
  // A hat goes over the hair of the person. Only what would stick out is pressed flat.
  if (p.hat && hairs[p.hair].tall) p.hair = 'short'
  if (p.face !== 'none') known('face', p.face, faces)
  for (const hand of p.gesture) if (hand) known('hand', hand.kind ?? hand, HANDS)
  const { hip, lean, nod, hands, feet, bend, knee, side, shirt, second } = p,
    wear = tops[p.top],
    color = shirt,
    cloth = wear.arm ? (second ?? wear.arm) : color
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
  const shins = feet.map((foot, i) => {
    const far = Math.hypot(foot[0] - hipAt[i][0], foot[1] - hipAt[i][1]),
      half = far > 57 ? far / 2 + (side ? 0.22 : 0.12) : 33
    return joint(hipAt[i], foot, half, half, knee[i])
  })
  return {
    ...p,
    wear,
    color,
    accent: p.accent,
    legColor: wear.pants ? (second ?? wear.pants) : p.pants,
    hx,
    hy,
    sx,
    sy,
    cx,
    cy,
    shoulders: sh,
    hipAt,
    knees: shins.map((j) => j.mid),
    ankles: shins.map((j) => j.end),
    bones: [0, 1].map((i) => {
      const [gx, gy, ex, ey, front] = hands[i],
        j = front ? { mid: [ex, ey], end: [gx, gy] } : reach(sh[i], [gx, gy], ex === undefined ? undefined : [ex, ey], bend[i])
      return { ...j, front }
    }),
    /** The sleeves: their color, their length, and whether they are sewn on in another color */
    cloth,
    short: wear.sleeve === 'short',
    sewn: cloth !== color,
    /** Half the width of the body at the shoulders and at the hem, and of the neck */
    half,
    neckAt: side ? 7 : 9,
  }
}
