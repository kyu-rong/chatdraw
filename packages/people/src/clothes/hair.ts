import { colors, palette, tone } from '@chatdraw/colors'
import { type Ink, line, W } from '../pen.ts'
const ball = (x: number, y: number, r: number, c: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${colors.outline}" stroke-width="${W}"/>`
const cap = 'M-21.500 0C-25 -29 25 -29 21.500 0C19 -8 12 -12 2 -11C-8 -10 -17 -10 -21.500 0Z'
const part = 'M-21.500 3C-27 -31 27 -31 21.500 3C19 -7 10 -12 0 -19C-10 -12 -19 -7 -21.500 3Z'
const bangs = 'M-21.500 4C-27 -31 27 -31 21.500 4L17.500 -8.500H-17.500Z'
const long = 'M-24 34C-32 -36 32 -36 24 34Q12 38 0 36T-24 34Z'
interface Dye {
  c: string
  f: Ink
  s: (d: string) => string
  shine: string
  side: boolean
}
export interface Hair {
  draw: (dye: Dye) => [behind: string, over: string]
  brow?: number
  gaze?: number
  wraps?: true
  tall?: true
}
/**
 * One entry holds all of a hair style.
 *
 * - `draw` gives [behind the body, over the head]. `c` is the color and `f` fills with it, `s` draws a strand, `shine` is a gleam
 * - `brow` moves the eyebrows down, clear of the hair. `gaze` is how far the face may look down
 * - `wraps` it falls over the neck and the shoulders
 * - `tall` it would stick out of a hat
 */
const HAIRS = {
  short: { brow: 1.8, draw: ({ f, shine }) => ['', line(cap, f) + shine] },
  messy: {
    tall: true,
    brow: 2.6,
    draw: ({ f }) => [
      '',
      line('M-22 0C-27 -12 -24 -24 -17 -25L-16 -31L-8 -28L-2 -34L4 -28L13 -31L14 -25C24 -22 26 -10 22 0C20 -6 18 -10 14 -13L9 -8L4 -14L-2 -8L-8 -14L-13 -8C-18 -8 -20 -4 -22 0Z', f),
    ],
  },
  side: { brow: 1.8, draw: ({ f, s }) => ['', line('M-21.500 1C-26 -30 24 -31 21.500 -1C18 -10 10 -9 -6 -15C-10 -8 -18 -8 -21.500 1Z', f) + s('M-5 -16q5 -6 14 -6')] },
  fringe: {
    brow: 1.8,
    draw: ({ f, s }) => ['', line('M-21.500 3C-28 -32 28 -32 21.500 3C20 -3 19 -6 17 -9L11 -7L6 -10L0 -7L-6 -10L-12 -7L-17 -9C-19 -6 -20 -2 -21.500 3Z', f) + s('M0 -21q-6 4 -7 9M0 -21q6 4 7 9')],
  },
  pomp: {
    tall: true,
    brow: 2.2,
    draw: ({ f, s }) => [
      '',
      line('M-21 -4C-24 -14 -20 -20 -14 -22C-13 -37 20 -39 24 -23C25 -14 23 -8 21 -3C19 -10 14 -14 4 -14C-8 -14 -17 -12 -21 -4Z', f) + s('M-9 -21C-6 -29 8 -31 16 -26M-5 -18C2 -24 10 -24 17 -20'),
    ],
  },
  buzz: { draw: ({ f }) => ['', line('M-21 -5C-22 -26 22 -26 21 -5C15 -15 -15 -15 -21 -5Z', f)] },
  bob: { draw: ({ f, shine }) => [line('M-24 17C-33 -34 33 -34 24 17Q12 22 0 20T-24 17Z', f), line(cap, f) + shine] },
  bangs: { brow: 1.8, draw: ({ f, s }) => [line('M-24 17C-33 -34 33 -34 24 17Q12 22 0 20T-24 17Z', f), line(bangs, f) + s('M-7 -10v-8M1 -10v-10M9 -10v-8')] },
  long: { draw: ({ f, s }) => [line(long, f), line(part, f) + s('M-3 -20q-10 4 -14 14M3 -20q10 4 14 14')] },
  wavy: {
    draw: ({ f, s }) => [line('M-22 -8C-36 2 -23 10 -31 20C-37 30 -26 32 -25 40Q-12 45 0 41T25 40C26 32 37 30 31 20C23 10 36 2 22 -8Z', f), line(part, f) + s('M-3 -20q-10 4 -14 14M3 -20q10 4 14 14')],
  },
  tail: { draw: ({ f, shine }) => [line('M14 -14C34 -20 38 6 28 20C28 6 24 0 14 -4Z', f), line(cap, f) + shine] },
  bun: { tall: true, draw: ({ c, f, shine }) => [ball(0, -27, 8, c), line(cap, f) + shine] },
  buns: { tall: true, draw: ({ c, f }) => [ball(-16, -22, 8, c) + ball(16, -22, 8, c), line(part, f)] },
  braids: { draw: ({ c, f, s }) => [[-1, 1].map((k) => [34, 24, 14].map((y) => ball(k * 25, y, 6, c)).join('')).join(''), line(part, f) + s('M0 -19v-3')] },
  curly: {
    brow: 3,
    draw: ({ c, f }) => [
      (
        [
          [-20, -8],
          [-15, -19],
          [-4, -25],
          [8, -24],
          [18, -16],
          [22, -5],
          [-23, 3],
          [24, 5],
        ] as const
      )
        .map(([x, y]) => ball(x, y, 7, c))
        .join(''),
      line(cap, f),
    ],
  },
  afro: {
    tall: true,
    draw: ({ c, s }) => [ball(0, -8, 31, c) + s('M-21 -18q3 -7 9 -10M10 -31q8 3 12 10M-26 -2q-1 -5 1 -9'), line('M-21 -3C-20 -24 20 -24 21 -3C16 -13 -16 -13 -21 -3Z', { fill: c })],
  },
  bald: { draw: () => ['', ''] },
  cap: {
    brow: 1.8,
    gaze: 4,
    draw: () => [
      '',
      line('M-21.500 -5C-22 -30 22 -30 21.500 -5Z', { fill: palette.blue[100] }) + line('M8 -10Q28 -12 37 -6Q37 -3 31 -3H8Z', { fill: palette.blue[400] }) + line('M0 -23V-7', { w: 2.4 }),
    ],
  },
  beanie: {
    brow: 1.8,
    draw: ({ f }) => [
      line('M-22 12C-25 -6 25 -6 22 12Z', f),
      line('M-21 -10C-22 -36 22 -36 21 -10Z', { fill: palette.red[100] }) +
        line('M-23 -16H23V-8H-23Z', { fill: palette.white }) +
        [-12, 0, 12].map((x) => line(`M${x} -15v6`, { w: 2.4 })).join('') +
        ball(0, -33, 5, palette.white),
    ],
  },
  hijab: {
    wraps: true,
    draw: ({ c, side }) => {
      const s = c === colors.outline ? palette.purple[100] : c,
        f2 = (d: string, o?: Ink) => line(d, { fill: s, ...o }),
        fold = (d: string) => line(d, { w: 2, stroke: tone(s) })
      // One cloth: it wraps the head, closes under the chin and falls over the neck, the shoulders and the chest
      const drape = side
        ? f2('M-21 9C-22 19 -21 25 -18.500 32Q-9 40 3 41Q14 39 18.500 31C20 24 20 17 20 9Q14 23 0 23T-21 9Z')
        : f2('M-21 10C-22 20 -26 26 -26.500 33Q-14 43 0 44Q14 43 26.500 33C26 26 22 20 21 10Q14 23 0 23T-21 10Z')
      return [
        '',
        drape +
          (side ? fold('M-13 29Q-8 35 1 37M1 30Q7 34 13 33') : fold('M-19 29Q-11 37 -1 39M-2 31Q7 37 18 34')) +
          line('M0 -27C-22 -27 -27 -9 -25.500 7C-24 20 -13 27 0 27S24 20 25.500 7C27 -9 22 -27 0 -27ZM0 -15.500C11 -15.500 17 -8 17 1S11 18.500 0 18.500S-17 10 -17 1S-11 -15.500 0 -15.500Z', {
            fill: s,
            rule: true,
          }) +
          line('M-21 15Q-4 30 17 22', { w: 2.2 }) +
          fold('M-13 -21Q-20 -14 -21 -3M12 -22Q19 -16 21 -5'),
      ]
    },
  },
} satisfies Record<string, Hair>

export type HairName = keyof typeof HAIRS
export const hairs: Record<HairName, Hair> = HAIRS
export const drawHair = (name: HairName, c: string = colors.outline, side = false) => {
  const s = (d: string) => line(d, { w: 2.2, stroke: c === colors.outline ? palette.gray[600] : colors.outline })
  return hairs[name].draw({ c, side, s, f: { fill: c }, shine: s('M-12 -18q5 -5 11 -5') })
}
/** Follows the jaw and leaves the mouth free. */
export const beard = (c: string, look = 0, up = 0) =>
  `<g transform="translate(${-look} ${-up})">${line('M-20.800 1C-21 30 21 30 20.800 1C18 11 11 16.500 0 16.500S-18 11 -20.800 1Z', { fill: c })}</g>`
