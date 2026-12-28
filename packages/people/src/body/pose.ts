import { colors } from '@chatdraw/colors'
import { lookOf } from '../cast.ts'
import { hairs } from '../clothes/hair.ts'
import { type Top, tops } from '../clothes/tops.ts'
import type { Look } from '../look.ts'
import type { Point } from '../pen.ts'
import type { FaceName } from './faces.ts'
import type { Grip, HandName } from './hands.ts'
import { joint, type Joint, reach } from './limbs.ts'

type Pair<T> = [T, T]
/** Where a hand is, then where the elbow points, then 1 when the arm is in front of the body or 3 when the scene draws the hand, then how far the shoulder moves */
export type Hand = [x: number, y: number, elbowX?: number, elbowY?: number, front?: 1 | 3, shoulder?: number]
/** A hand that is not just closed: its shape, and its direction when it does not follow the arm */
export type Gesture = HandName | { kind: HandName; angle?: number } | null

/** Clothes that a scene needs. Not who someone is: the skin, the beard and the color of the hair belong in its `looks`. */
export type Must = Partial<Pick<Look, 'hair' | 'top' | 'shirt' | 'second' | 'bottom' | 'pants'>> & {
  /** 'cap', or true when the scene draws the hat itself */
  hat?: 'cap' | boolean
  specs?: false
  beard?: false
}

/** Everything that a scene can say about a person */
export interface Pose {
  /** Who it is: a name from the `people` of the scene */
  who?: string
  /** Where they stand */
  at?: number
  flip?: boolean
  side?: boolean
  hip?: Point
  lean?: number
  /** To put a thing between the parts */
  part?: 'all' | 'body' | 'arms' | 'grips' | 'head'
  /** In a side view, 'rest' is an arm that hangs beside the body */
  hands: Pair<Hand | 'rest'>
  far?: Pair<boolean>
  gesture?: [Gesture, Gesture?]
  /** An open hand: the first, the second or 2 for both */
  open?: 0 | 1 | 2
  grips?: Grip[]
  glove?: string
  rolled?: boolean
  whole?: boolean
  /** Draws the second hand once more, over the first */
  top1?: boolean
  legs?: boolean | 'sit' | 'cross'
  feet?: Pair<Point>
  knee?: Pair<1 | -1>
  toes?: Pair<1 | -1>
  /** The foot that stands on its heel */
  heel?: 0 | 1
  floor?: number
  shoes?: 'none' | 'bare'
  skates?: boolean
  /** The leg in plaster */
  plaster?: 0 | 1
  face?: FaceName | 'none'
  nod?: Point
  look?: number
  up?: number
  tilt?: number
  /** Things: behind the person, in the hands, over everything */
  behind?: string
  held?: string
  over?: string
  must?: Must
  satba?: string
}

/** What holds when neither the pose nor the look says anything */
const DEFAULTS = {
  at: 0,
  flip: false,
  side: false,
  hip: [0, 142] as Point,
  lean: 0,
  part: 'all' as NonNullable<Pose['part']>,
  far: [false, false] as Pair<boolean>,
  gesture: [] as Gesture[],
  grips: [] as Grip[],
  glove: '',
  rolled: false,
  whole: false,
  top1: false,
  legs: true as NonNullable<Pose['legs']>,
  feet: [
    [-12, 206],
    [12, 206],
  ] as Pair<Point>,
  knee: [1, -1] as Pair<number>,
  toes: [-1, 1] as Pair<number>,
  floor: 205,
  skates: false,
  hat: false as NonNullable<Must['hat']>,
  face: 'calm' as NonNullable<Pose['face']>,
  nod: [0, 0] as Point,
  look: 0,
  up: 0,
  tilt: 0,
  behind: '',
  held: '',
  over: '',
  specs: false,
  beard: false,
  bottom: 'pants' as NonNullable<Look['bottom']>,
  pants: colors.outline as string,
  satba: '',
}

type Rested = Pose & { hands: Pair<Hand> }
/**
 * Side view with one busy hand: hands:[busy, 'rest']. The busy arm becomes the far one and the near arm hangs beside the
 * body, so both hands show and no arm hangs below the other.
 */
const rested = (pose: Pose): Rested => {
  const [first, second] = pose.hands
  if (first !== 'rest' && second !== 'rest') return { ...pose, hands: [first, second] }
  const [x, y] = pose.hip ?? [0, 142],
    front = x + (pose.lean ?? 0),
    back: Hand = [x - 9, y + 3, x - 13, y - 25],
    idle: Hand = [x + 25, y - 7, front + 25, y - 31, 1, 11],
    busy = first === 'rest' ? second : first,
    gesture = first === 'rest' ? pose.gesture?.[1] : pose.gesture?.[0]
  if (busy === 'rest') return { ...pose, hands: [back, idle] }
  const [hx, hy, ex = 0, ey = 0] = busy
  if (hx < x + 12) return { ...pose, hands: [busy, idle], gesture: [gesture ?? null] }
  // The elbow of the busy arm stays in front of the body, far enough from the hand for a whole forearm
  const low = hy > y - 24,
    mx = Math.max(ex, front + 22),
    rise = Math.sqrt(Math.max(0, 27 ** 2 - (hx - mx) ** 2)),
    my = low ? Math.max(y - 46, hy - rise) : Math.min(y - 18, Math.max(ey, hy + rise)),
    open = pose.open === 0 ? 1 : pose.open
  return { ...pose, hands: [back, [hx, hy, mx, my, 1, 11]], gesture: [null, gesture ?? (open === undefined ? 'wrap' : null)], far: [false, true], open, top1: true }
}
/** Leaves out what is not set, so that it does not hide a value from below */
const set = <T extends object>(given: T) => Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined)) as T

/** Works out where every joint is and which clothes are worn. The other files only draw the result. */
export function figure(given: Pose) {
  const pose = rested(given)
  const p = { ...DEFAULTS, ...set(pose), ...set(lookOf(pose.who)), ...set(pose.must ?? {}) }
  // A hat goes over the hair of the person. Only what would stick out is pressed flat.
  if (p.hat && hairs[p.hair].tall) p.hair = 'short'
  const { hip, lean, nod, hands, feet, knee, side, shirt, second } = p,
    wear: Top = tops[p.top],
    cloth = wear.arm ? (second ?? wear.arm) : shirt
  const [hx, hy] = hip,
    sx = hx + lean,
    sy = hy - 60,
    cx = sx + lean * 0.25 + nod[0],
    cy = sy - 34 + nod[1]
  // On a chair both thighs lie behind each other
  const apart = side ? (hy > 153 && hy < 162 ? 0 : 3) : 8,
    hipAt: Pair<Point> = [
      [hx - apart, hy],
      [hx + apart, hy],
    ],
    shoulders: Pair<Point> = side
      ? [
          [sx - 5 + (hands[0][5] ?? 0), sy + 6],
          [sx + 3 + (hands[1][5] ?? 0), sy + 6],
        ]
      : [
          [sx - 16 + (hands[0][5] ?? 0), sy + 4],
          [sx + 16 + (hands[1][5] ?? 0), sy + 4],
        ]
  const shin = (i: 0 | 1) => {
    const far = Math.hypot(feet[i][0] - hipAt[i][0], feet[i][1] - hipAt[i][1]),
      half = far > 57 ? far / 2 + (side ? 0.22 : 0.12) : 33
    return joint(hipAt[i], feet[i], half, half, knee[i])
  }
  const bone = (i: 0 | 1): Bone => {
    const [gx, gy, ex, ey, front] = hands[i],
      elbow: Point | undefined = ex === undefined || ey === undefined ? undefined : [ex, ey]
    return { ...(front && elbow ? { mid: elbow, end: [gx, gy] } : reach(shoulders[i], [gx, gy], elbow, i ? -1 : 1)), front }
  }
  const shins = [shin(0), shin(1)] as const
  return {
    ...p,
    wear,
    color: shirt,
    legColor: wear.pants ? (second ?? wear.pants) : p.pants,
    hx,
    hy,
    sx,
    sy,
    cx,
    cy,
    shoulders,
    hipAt,
    knees: [shins[0].mid, shins[1].mid] as Pair<Point>,
    ankles: [shins[0].end, shins[1].end] as Pair<Point>,
    bones: [bone(0), bone(1)] as const,
    /** The sleeves: their color, their length, and whether they are sewn on in another color */
    cloth,
    short: wear.sleeve === 'short',
    sewn: cloth !== shirt,
    /** Half the width of the body at the shoulders and at the hem, and of the neck */
    half: (side ? [16, 13] : [22, 16]) as Pair<number>,
    neckAt: side ? 7 : 9,
  }
}
export type Bone = Joint & { front?: 1 | 3 | undefined }
export type Figure = ReturnType<typeof figure>
