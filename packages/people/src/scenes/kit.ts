import type { Arm, Must, Pose } from '../body/pose.ts'
// What several scene files share: poses to start from, and small things
import { clothes, colors, palette } from '@chatdraw/colors'
import { prop as p } from '../props.ts'
import { line } from '../pen.ts'
export const w = { fill: palette.white },
  f = (c: string | undefined) => ({ fill: c })
/** A pose without arms, for scenes to start from */
type Stance = Omit<Pose, 'arms'>
export const st: Stance = {
    side: true,
    lean: 2,
    far: [false, true],
    feet: [
      [-9, 206],
      [8, 206],
    ],
    knee: [-1, -1],
    toes: [1, 1],
    look: 5,
  },
  HANG: Arm = { hand: [-10, 145], elbowNear: [-13, 117] }
export const step: Stance = {
    ...st,
    lean: 3,
    feet: [
      [-26, 198.5],
      [24, 206],
    ],
  },
  L: Arm = { hand: [-22, 142], elbowNear: [-24, 114] },
  R: Arm = { hand: [22, 142], elbowNear: [24, 114] }
export const seat: Stance = {
    ...st,
    hip: [-14, 158],
    lean: 5,
    feet: [
      [3, 206],
      [13, 206],
    ],
    up: 1,
  },
  chair = p.chair(-16, 166)

export const ring = (x: number, y: number, r: number, c = palette.white, w = 3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${colors.outline}" stroke-width="${w}"/>`
/** Moves, turns and scales a drawing. `flip` mirrors it. */
export const g = (x: number, y: number, s: string, a = 0, k = 1, flip = false) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${flip ? `${-k} ${k}` : k})">${s}</g>`
export const bubble = (x: number, s: string, W = 26) =>
  g(x, 0, line(`M${6 - W} -42H${W - 6}Q${W} -42 ${W} -36V-20Q${W} -14 ${W - 6} -14H6L0 -3L-6 -14H${6 - W}Q${-W} -14 ${-W} -20V-36Q${-W} -42 ${6 - W} -42Z`, w) + s)
/** Pain: a small red flash pointing at the place that hurts */
export const bolt = (x: number, y: number, a = 0, k = 1) => g(x, y, line('M2 -11L-6 2H0L-3 11L7 -3H1Z', { fill: colors.danger, w: 2.4 }), a, k)
export const beer = (x: number, y: number, a = 0) =>
  g(
    x,
    y,
    line('M9 -5Q18 -5 17 3T9 9', { w: 3 }) +
      line('M-9 -12H9V11Q9 14 6 14H-6Q-9 14 -9 11Z', f(palette.yellow[100])) +
      line('M-11 -11Q-11 -19 -4 -17Q0 -22 5 -17Q12 -18 11 -11Q7 -7 3 -10Q-2 -6 -5 -10Q-9 -7 -11 -11Z', { fill: palette.white, w: 2.4 }) +
      line('M-3.500 -1v9M3 -1v9', { w: 1.8, stroke: palette.yellow[400] }),
    a,
  )

export const trousers: Must = { bottom: 'pants' },
  sporty: Must = { top: 'tee', bottom: 'shorts', pants: clothes.navy }
export const ground = (x1: number, x2: number, y = 213) => line(`M${x1} ${y}H${x2}`, { w: 3 })
export const wave = (x: number, y: number, n = 4) => line(`M${x} ${y}` + 'q7 -8 14 0t14 0'.repeat(n), { w: 3, stroke: colors.waterEdge })
export const note = (x: number, y: number, k = 1) =>
  g(x, y, line('M-3 6V-9L7 -12V3', { w: 2.6 }) + `<ellipse cx="-6" cy="6" rx="4" ry="3.200" fill="${colors.outline}"/><ellipse cx="4" cy="3" rx="4" ry="3.200" fill="${colors.outline}"/>`, 0, k)
export const ball = (x: number, y: number, r: number, c: string, s: string) => ring(x, y, r, c) + g(x, y, s)
export const PAD = (x: number, y: number, a = 0) =>
  g(
    x,
    y,
    line('M-13 -7H13Q20 -7 21 4Q21 11 15 9L9 4H-9L-15 9Q-21 11 -21 4Q-20 -7 -13 -7Z', f(colors.darkPlastic)) +
      line('M-12 -3v6M-15 0h6', { w: 2, stroke: palette.white }) +
      line('M10 -1h.1M14 2h.1', { w: 3.4, stroke: palette.yellow[100] }),
    a,
  )
