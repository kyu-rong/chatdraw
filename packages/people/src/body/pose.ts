import { colors } from '@chatdraw/colors'
import { hairs } from '../clothes/hair.ts'
import { type Top, tops } from '../clothes/tops.ts'
import type { Look } from '../look.ts'
import type { Point } from '../pen.ts'
import type { FaceName } from './faces.ts'
import type { Grip, HandName } from './hands.ts'
import { joint, type Joint, reach } from './limbs.ts'

type Pair<T> = [T, T]
/** An arm is given by its hand. The elbow is worked out, or set where a picture needs it. */
export interface Arm {
  hand: Point
  /** Exactly where the elbow is. The arm is in front of the body and may look shorter than it is. */
  elbow?: Point
  /** Which way the elbow points */
  elbowNear?: Point
  /** 'none' when the scene draws the hand itself */
  shape?: HandName | 'none'
  /** Direction of the hand in degrees. Without it, the hand follows the arm. */
  angle?: number
  /** Moves the shoulder forward, for the second arm in a side view */
  shoulder?: number
  /** Draws the hand once more, over the other arm */
  onTop?: boolean
}
/** Clothes that a scene needs. Not who someone is: the skin, the beard and the color of the hair belong in its `looks`. */
export type Must = Partial<Pick<Look, 'hair' | 'top' | 'shirt' | 'second' | 'bottom' | 'pants'>> & {
  /** 'cap', or true when the scene draws the hat itself */
  hat?: 'cap' | boolean
  specs?: false
  beard?: false
}

/** Everything that a scene can say about a person */
export interface Pose {
  /** Where they stand */
  at?: number
  flip?: boolean
  side?: boolean
  hip?: Point
  lean?: number
  /** Two points are enough when only the hands matter. In a side view, 'rest' is an arm that hangs beside the body. */
  arms: Pair<Point | Arm | 'rest'>
  far?: Pair<boolean>
  grips?: Grip[]
  glove?: string
  rolled?: boolean
  whole?: boolean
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
  /** On the clothes, under the head: a collar, a clasp */
  worn?: string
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
  far: [false, false] as Pair<boolean>,
  grips: [] as Grip[],
  glove: '',
  rolled: false,
  whole: false,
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
  worn: '',
  held: '',
  over: '',
  specs: false,
  beard: false,
  bottom: 'pants' as NonNullable<Look['bottom']>,
  pants: colors.outline as string,
  satba: '',
}

/**
 * Finds the place of an arm at rest. The busy arm becomes the far one and the near arm hangs beside the body, so both hands
 * show and no arm hangs below the other.
 */
const rested = (pose: Pose): Pose & { arms: Pair<Arm> } => {
  const asArm = (arm: Point | Arm | 'rest') => (Array.isArray(arm) ? { hand: arm } : arm),
    [first, second] = [asArm(pose.arms[0]), asArm(pose.arms[1])]
  if (first !== 'rest' && second !== 'rest') return { ...pose, arms: [first, second] }
  const [x, y] = pose.hip ?? [0, 142],
    front = x + (pose.lean ?? 0),
    back: Arm = { hand: [x - 9, y + 3], elbowNear: [x - 13, y - 25] },
    idle: Arm = { hand: [x + 25, y - 7], elbow: [front + 25, y - 31], shoulder: 11 },
    busy = first === 'rest' ? second : first
  if (busy === 'rest') return { ...pose, arms: [back, idle] }
  const [hx, hy] = busy.hand,
    [ex, ey] = busy.elbow ?? busy.elbowNear ?? [0, 0]
  if (hx < x + 12) return { ...pose, arms: [busy, idle] }
  // The elbow of the busy arm stays in front of the body, far enough from the hand for a whole forearm
  const low = hy > y - 24,
    mx = Math.max(ex, front + 22),
    rise = Math.sqrt(Math.max(0, 27 ** 2 - (hx - mx) ** 2)),
    my = low ? Math.max(y - 46, hy - rise) : Math.min(y - 18, Math.max(ey, hy + rise))
  return { ...pose, arms: [back, { ...busy, elbow: [mx, my], shape: busy.shape ?? 'wrap', shoulder: 11, onTop: true }], far: [false, true] }
}
/** Leaves out what is not set, so that it does not hide a value from below */
const set = <T extends object>(given: T) => Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined)) as T

/** Works out where every joint is and which clothes are worn. The other files only draw the result. */
export function figure(given: Pose, look: Look) {
  const pose = rested(given)
  const p = { ...DEFAULTS, ...set(pose), ...set(look), ...set(pose.must ?? {}) }
  // A hat goes over the hair of the person. Only what would stick out is pressed flat.
  if (p.hat && hairs[p.hair].tall) p.hair = 'short'
  const { hip, lean, nod, arms, feet, knee, side, shirt, second } = p,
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
          [sx - 5 + (arms[0].shoulder ?? 0), sy + 6],
          [sx + 3 + (arms[1].shoulder ?? 0), sy + 6],
        ]
      : [
          [sx - 16 + (arms[0].shoulder ?? 0), sy + 4],
          [sx + 16 + (arms[1].shoulder ?? 0), sy + 4],
        ]
  const shin = (i: 0 | 1) => {
    const far = Math.hypot(feet[i][0] - hipAt[i][0], feet[i][1] - hipAt[i][1]),
      half = far > 57 ? far / 2 + (side ? 0.22 : 0.12) : 33
    return joint(hipAt[i], feet[i], half, half, knee[i])
  }
  const bone = (i: 0 | 1): Joint => {
    const { hand, elbow, elbowNear } = arms[i]
    return elbow ? { mid: elbow, end: hand } : reach(shoulders[i], hand, elbowNear, i ? -1 : 1)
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
export type Figure = ReturnType<typeof figure>
