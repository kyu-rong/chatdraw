// What several scene files share: poses to start from, and small things
import { prop as p, WOOD } from './figure.mjs'
import { line, C, INK } from './pen.mjs'
export const w = { fill: '#fff' },
  S = (name, ko, svg, box = [-80, 0, 160, 222]) => ({ name, ko, svg, box }),
  f = (c) => ({ fill: c })
export const st = {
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
  HANG = [-10, 145, -13, 117],
  HID = 'rest'
export const step = {
    ...st,
    lean: 3,
    feet: [
      [-26, 198.5],
      [24, 206],
    ],
  },
  L = [-22, 142, -24, 114],
  R = [22, 142, 24, 114]
export const seat = {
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
export const RED = '#f08f7a',
  BLUE = '#7fa3dc',
  GRAY = '#5d636f',
  GREEN = '#4f8265'
export const ring = (x, y, r, c = '#fff') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${INK}" stroke-width="3"/>`
export const g = (x, y, s, a = 0, k = 1) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${k})">${s}</g>`
export const bubble = (x, s, W = 26) =>
  g(x, 0, line(`M${6 - W} -42H${W - 6}Q${W} -42 ${W} -36V-20Q${W} -14 ${W - 6} -14H6L0 -3L-6 -14H${6 - W}Q${-W} -14 ${-W} -20V-36Q${-W} -42 ${6 - W} -42Z`, w) + s)
export const bolt = (x, y, a = 0, k = 1) => g(x, y, line('M2 -11L-6 2H0L-3 11L7 -3H1Z', { fill: RED, w: 2.4 }), a, k)
export const beer = (x, y, a = 0) =>
  g(
    x,
    y,
    line('M9 -5Q18 -5 17 3T9 9', { w: 3 }) +
      line('M-9 -12H9V11Q9 14 6 14H-6Q-9 14 -9 11Z', f('#ffd36b')) +
      line('M-11 -11Q-11 -19 -4 -17Q0 -22 5 -17Q12 -18 11 -11Q7 -7 3 -10Q-2 -6 -5 -10Q-9 -7 -11 -11Z', { fill: '#fff', w: 2.4 }) +
      line('M-3.500 -1v9M3 -1v9', { w: 1.8, stroke: '#d9a23c' }),
    a,
  )
export const SNOW = '#eaf1fb',
  WATER = '#a9cdf0',
  GRASS = '#a9c49d'
export const trousers = { bottom: 'pants' },
  shorts = { bottom: 'shorts', pants: '#4a6291' },
  sporty = { top: 'tee', bottom: 'shorts', pants: '#4a6291' }
export const ground = (x1, x2, y = 213) => line(`M${x1} ${y}H${x2}`, { w: 3 })
export const wave = (x, y, n = 4) => line(`M${x} ${y}` + 'q7 -8 14 0t14 0'.repeat(n), { w: 3, stroke: '#5a8fc7' })
export const note = (x, y, k = 1) =>
  g(x, y, line('M-3 6V-9L7 -12V3', { w: 2.6 }) + `<ellipse cx="-6" cy="6" rx="4" ry="3.200" fill="${INK}"/><ellipse cx="4" cy="3" rx="4" ry="3.200" fill="${INK}"/>`, 0, k)
export const tree = (x, y, k = 1) => g(x, y, line('M-4 0V-14H4V0Z', f(WOOD)) + line('M0 -62L-22 -30H-13L-26 -12H26L13 -30H22Z', f(GREEN)), 0, k)
export const ball = (x, y, r, c, s) => ring(x, y, r, c) + g(x, y, s)
export const PAD = (x, y, a = 0) =>
  g(
    x,
    y,
    line('M-13 -7H13Q20 -7 21 4Q21 11 15 9L9 4H-9L-15 9Q-21 11 -21 4Q-20 -7 -13 -7Z', f(GRAY)) +
      line('M-12 -3v6M-15 0h6', { w: 2, stroke: '#fff' }) +
      line('M10 -1h.1M14 2h.1', { w: 3.4, stroke: C.yellow }),
    a,
  )
