import { colors } from '@chatdraw/colors'
import { line, type Point, n, pt, W } from '../pen.ts'
import { dot } from './limbs.ts'
type Part = [x1: number, y1: number, x2: number, y2: number, width: number]
interface Drawing {
  parts: Part[]
  lines: string
}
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
} satisfies Record<string, Drawing>

export type HandName = keyof typeof HANDS
export const handShape = (kind: HandName, at: Point, turn: number, skin: string, flip = Math.cos((turn * Math.PI) / 180) < -0.01, wrist = '') => {
  const { parts, lines }: Drawing = HANDS[kind],
    draw = (k: number, c: string) => parts.map(([a, b, x, y, w]) => line(`M${a} ${b}L${x} ${y}`, { w: w + k * W, stroke: c })).join('')
  const T = `<g transform="translate(${pt(at)}) rotate(${n(turn)})${flip ? ' scale(1 -1)' : ''}${kind === 'open' ? ' scale(.88)' : ''}">`
  return T + draw(1, colors.outline) + '</g>' + wrist + T + draw(-1, skin) + (lines ? line(lines, { w: 1.7 }) : '') + '</g>'
}
/** Where a hand is on a thing, and its shape */
export type Grip = [x: number, y: number, hand?: { kind: HandName; angle: number }]
/** A hand on a thing: a dot, or a shape when the pose names one */
export const grip = ([x, y, hand]: Grip, skin: string) => (hand ? handShape(hand.kind, [x, y], hand.angle, skin) : dot([x, y], 14 + W) + dot([x, y], 14 - W, skin))
