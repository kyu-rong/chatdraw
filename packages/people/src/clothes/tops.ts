import { clothes, colors, palette, tone } from '@chatdraw/colors'
import { type Ink, line } from '../pen.ts'

/** Writes a point of the body for a path */
type Spot = (u: number, v: number) => string
type UV = [u: number, v: number]
const path =
  (at: Spot) =>
  (...p: UV[]) =>
    'M' + p.map(([u, v]) => at(u, v)).join('L')
const soft = (d: string, c: string, o: Ink = {}) => line(d, { w: 1.8, stroke: tone(c), ...o })
const stitch = (d: string, c = clothes.white) => line(d, { w: 1.5, stroke: c, dash: '2.6 2.8' })
const dots = (at: Spot, list: UV[], w = 4, c = colors.outline) => list.map(([u, v]) => line(`M${at(u, v)}l.1 0`, { w, stroke: c })).join('')
/** Ribs between two heights, as at a hem */
const ribs = (at: Spot, from: number, to: number, v0: number, v1: number, c: string, step = 4) => {
  let d = ''
  for (let u = from; u <= to + 0.01; u += step) d += `M${at(u, v0)}L${at(u, v1)}`
  return soft(d, c)
}
const neck = (at: Spot, c: string, l = -9, r = 9, deep = 3) =>
  line(`M${at(l, -5)}Q${at((l + r) / 2, deep)} ${at(r, -5)}`) + soft(`M${at(l - 3, -3.5)}Q${at((l + r) / 2, deep + 7)} ${at(r + 3, -3.5)}`, c)
/** A column of knitted cables */
const cable = (at: Spot, u: number, from: number, to: number, c: string) => {
  let d = ''
  for (let v = from; v < to; v += 8) d += `M${at(u - 3, v)}Q${at(u + 3, v + 2)} ${at(u + 3, v + 6)}M${at(u + 3, v)}Q${at(u - 3, v + 2)} ${at(u - 3, v + 6)}`
  return soft(d, c)
}
const folds = (at: Spot, c: string, k = 1) => soft(`M${at(-13.5 * k, 45)}Q${at(-9 * k, 47)} ${at(-7 * k, 52)}M${at(14 * k, 37)}Q${at(9 * k, 40)} ${at(7 * k, 46)}`, c)
const sideFolds = (at: Spot, c: string) => soft(`M${at(-8.5, 41)}Q${at(-4, 43)} ${at(-2, 49)}M${at(-8, 50)}Q${at(-4, 52)} ${at(-3, 56)}`, c)
const sideNeck = (at: Spot, c: string) => neck(at, c, -6, 7, 2)
const sideHem = (at: Spot, c: string) => line(path(at)([-13, 57], [13, 57])) + ribs(at, -10, 10, 59.5, 63, c)
export interface Top {
  sleeve: 'long' | 'short'
  cuff?: string
  rib?: true
  buttons?: true
  bands?: true
  arm?: string
  pants?: string
  hood?: true
  loose?: true
  front: (at: Spot, cloth: string, second?: string) => string
  side: (at: Spot, cloth: string, second?: string, covered?: boolean) => string
}
const teeSide = (at: Spot, c: string) => sideNeck(at, c) + sideFolds(at, c) + soft(path(at)([-12.5, 60], [12.5, 60]), c, { dash: '3 2.5' })
const shirtButtons: UV[] = [
  [12.6, 17],
  [12, 30],
  [11.3, 44],
  [10.8, 55],
]
/** The tie of a suit and the cloth of an apron */
const accent = palette.yellow[100]
/**
 * One entry holds all of a top.
 *
 * - `sleeve` 'long' or 'short', and what is on it: `cuff`, `rib`, `buttons`, `bands`
 * - `arm` the sleeves have another color, `pants` it covers the trousers, `hood`, `loose` it hangs open over an arm that reaches forward
 * - `front(at, cloth, second)` what is drawn on the body. at(u, v) follows the lean of the body: u across from the middle, v down from the shoulders
 * - `side(at, cloth, second, covered)` the same from the side: u from the back (-16) to the front (16). The opening stays at the front edge, clear of the shoulder
 */
const TOPS = {
  sweater: {
    sleeve: 'long',
    rib: true,
    front: (at, c) =>
      neck(at, c) + cable(at, -6, 16, 52, c) + cable(at, 6, 16, 52, c) + soft(`M${at(0, 14)}L${at(0, 54)}`, c) + line(path(at)([-16.5, 56], [16.5, 56])) + ribs(at, -12, 12, 58.5, 63, c),
    side: (at, c) => sideHem(at, c) + sideNeck(at, c) + cable(at, 7.5, 34, 50, c) + cable(at, -7.5, 34, 50, c),
  },
  tee: {
    sleeve: 'short',
    front: (at, c) =>
      neck(at, c) +
      soft(path(at)([-15.5, 60], [15.5, 60]), c, { dash: '3 2.5' }) +
      folds(at, c) +
      line(path(at)([4, 18], [13, 18], [13, 26], [8.5, 29], [4, 26]) + 'Z', { w: 2.2 }) +
      soft(path(at)([5, 20.5], [12, 20.5]), c),
    side: teeSide,
  },
  plain: { sleeve: 'short', front: (at, c) => neck(at, c) + soft(path(at)([-15.5, 60], [15.5, 60]), c, { dash: '3 2.5' }) + folds(at, c), side: teeSide },
  jacket: { sleeve: 'long', front: (at, c) => neck(at, c) + folds(at, c), side: (at, c) => sideNeck(at, c) + sideFolds(at, c) },
  stripe: {
    sleeve: 'long',
    bands: true,
    rib: true,
    front: (at, c, s) =>
      [23, 35, 47].map((v) => line(path(at)([-21.2 + v * 0.1, v], [21.2 - v * 0.1, v]), { w: 4, stroke: s ?? colors.outline, cap: 'butt' })).join('') + neck(at, c) + ribs(at, -12, 12, 59, 63, c),
    side: (at, c, s) =>
      [14, 26, 38, 50].map((v) => line(path(at)([-15.1 + v * 0.055, v], [15.1 - v * 0.055, v]), { w: 4, stroke: s ?? colors.outline, cap: 'butt' })).join('') +
      sideNeck(at, c) +
      ribs(at, -10, 10, 59, 63, c),
  },
  shirt: {
    sleeve: 'long',
    cuff: clothes.white,
    front: (at, c) =>
      folds(at, c) +
      soft(path(at)([-3.5, 8], [-3.5, 64]), c) +
      line(path(at)([3.5, 8], [3.5, 64]), { w: 2.2 }) +
      dots(
        at,
        [
          [0, 17],
          [0, 29],
          [0, 41],
          [0, 53],
        ],
        3.6,
      ) +
      line(path(at)([7, 19], [15, 19], [15, 28], [11, 31], [7, 28]) + 'Z', { w: 2.2 }) +
      soft(path(at)([7, 22], [15, 22]), c) +
      line(path(at)([0, 6], [-11, -7], [-14, 6], [-6, 10]) + 'Z', { fill: clothes.white }) +
      line(path(at)([0, 6], [11, -7], [14, 6], [6, 10]) + 'Z', { fill: clothes.white }) +
      soft(path(at)([-11, 4], [-6, 7]) + path(at)([11, 4], [6, 7]), clothes.white),
    side: (at, c, s, covered) =>
      sideFolds(at, c) +
      line(path(at)([covered ? 8.5 : 9.3, covered ? 40 : 7], [7.5, 64]), { w: 2.2 }) +
      dots(at, shirtButtons.slice(covered ? 2 : 0), 3.2) +
      line(path(at)([-1, -7], [8, -7], [12, 6], [3, 5]) + 'Z', { fill: clothes.white }) +
      soft(path(at)([4, 2.5], [9, 3.5]), clothes.white),
  },
  hoodie: {
    sleeve: 'long',
    hood: true,
    rib: true,
    front: (at, c) =>
      line(`M${at(-8, -7)}Q${at(-5, 5)} ${at(0, 8)}Q${at(5, 5)} ${at(8, -7)}Z`, { fill: tone(c) }) +
      line(`M${at(-8, -7)}Q${at(-5, 5)} ${at(0, 8)}Q${at(5, 5)} ${at(8, -7)}L${at(15, -6)}Q${at(12, 9)} ${at(0, 17)}Q${at(-12, 9)} ${at(-15, -6)}Z`, { fill: c, w: 2.6 }) +
      line(path(at)([0, 8], [0, 17]), { w: 2.2 }) +
      line(path(at)([-6, 14], [-6, 24]) + path(at)([6, 14], [6, 22]), { w: 2.2, stroke: colors.outline }) +
      line(path(at)([-6, 23], [-6, 26]) + path(at)([6, 21], [6, 24]), { w: 4 }) +
      line(path(at)([-9, 37], [9, 37], [14, 54], [-14, 54]) + 'Z') +
      soft(path(at)([-7, 40], [-10.5, 51]) + path(at)([7, 40], [10.5, 51]), c, { dash: '2.6 2.4' }) +
      line(path(at)([-16.5, 57], [16.5, 57]), { w: 2.2 }) +
      ribs(at, -12, 12, 59.5, 63, c),
    side: (at, c) =>
      line(`M${at(6, -8)}C${at(-2, -13)} ${at(-15, -14)} ${at(-21, -5)}C${at(-25, 3)} ${at(-22, 13)} ${at(-14, 14)}C${at(-6, 14)} ${at(2, 8)} ${at(9, 5)}Q${at(12, -2)} ${at(6, -8)}Z`, {
        fill: c,
        w: 2.6,
      }) +
      soft(`M${at(-17, -3)}Q${at(-18, 6)} ${at(-12, 8)}M${at(-11, -6)}Q${at(-8, 3)} ${at(3, 0)}`, c) +
      line(path(at)([9.5, 6], [10.5, 17]), { w: 2.2 }) +
      line(path(at)([10, 16], [10.2, 19]), { w: 4 }) +
      line(path(at)([13, 39], [5, 39], [0, 54], [13, 54])) +
      soft(path(at)([7, 42], [3.5, 51]), c, { dash: '2.6 2.4' }) +
      line(path(at)([-13, 57], [13, 57]), { w: 2.2 }) +
      ribs(at, -10, 10, 59.5, 63, c) +
      sideFolds(at, c),
  },
  suit: {
    sleeve: 'long',
    cuff: clothes.white,
    buttons: true,
    front: (at, c) =>
      line(path(at)([-9, -6], [0, 32], [9, -6]) + 'Z', { fill: clothes.white }) +
      line(path(at)([-3, 3], [3, 3], [4.5, 20], [0, 28], [-4.5, 20]) + 'Z', { fill: accent, w: 2.4 }) +
      soft(path(at)([-3.5, 14], [2, 10]) + path(at)([-4, 21], [4, 15]), accent) +
      line(path(at)([-3.5, -2], [3.5, -2], [2, 4], [-2, 4]) + 'Z', { fill: accent, w: 2.4 }) +
      line(path(at)([-9, -7], [-2, -2], [-6, 5]) + path(at)([9, -7], [2, -2], [6, 5]), { w: 2.2, fill: clothes.white }) +
      line(path(at)([-9, -6], [-16, 7], [-11, 10], [-14, 14], [0, 33]) + path(at)([9, -6], [16, 7], [11, 10], [14, 14], [0, 33], [0, 64])) +
      dots(at, [
        [4, 40],
        [4, 50],
      ]) +
      soft(path(at)([-9, 34], [-8, 54]) + path(at)([10, 34], [9, 54]), c) +
      line(path(at)([-15, 46], [-7, 47]) + path(at)([15, 46], [8, 47]), { w: 2.4 }) +
      line(path(at)([9, 20], [11, 17], [13, 20], [15, 17.5], [15.5, 22], [9, 22.5]) + 'Z', { fill: accent, w: 1.8 }),
    side: (at, c) =>
      line(`M${at(1, -7)}L${at(8, -7)}Q${at(16, -4)} ${at(16, 10)}L${at(15, 30)}Z`, { fill: clothes.white }) +
      line(path(at)([1, -7], [15, 31])) +
      line(path(at)([1, -7], [1.5, 7], [5.5, 7.5], [4.5, 11.5], [15, 31]), { w: 2 }) +
      dots(at, [
        [9, 40],
        [9, 50],
      ]) +
      line(path(at)([-6, 46], [3, 47], [3, 50], [-6, 49]) + 'Z', { w: 2 }) +
      soft(path(at)([-12.5, 28], [-11, 62]), c),
  },
  cardigan: {
    sleeve: 'long',
    rib: true,
    loose: true,
    front: (at, c, s) =>
      line(path(at)([-8, -6], [-5, 64], [5, 64], [8, -6]) + 'Z', { fill: s ?? clothes.white }) +
      soft(`M${at(-7, -4)}Q${at(0, 6)} ${at(7, -4)}M${at(-2, 36)}Q${at(0, 44)} ${at(-1, 54)}`, s ?? clothes.white) +
      line(path(at)([-11.5, -5], [-8.5, 64]) + path(at)([11.5, -5], [8.5, 64]), { w: 1.8, stroke: tone(c) }) +
      ribs(at, -9.5, -9.5, 0, 0, c) +
      dots(
        at,
        [
          [-9.8, 27],
          [-9.3, 36],
        ],
        3.6,
      ) +
      line(path(at)([-16.5, 40], [-10, 40], [-9.5, 52], [-15.5, 52]) + path(at)([16.5, 40], [10, 40], [9.5, 52], [15.5, 52]), { w: 2.2 }) +
      soft(path(at)([-16, 43], [-10, 43]) + path(at)([16, 43], [10, 43]), c) +
      soft(path(at)([-14, 59], [-14, 64]) + path(at)([-11, 59], [-11, 64]) + path(at)([11, 59], [11, 64]) + path(at)([14, 59], [14, 64]), c),
    side: (at, c, s) =>
      line(`M${at(3, -7)}L${at(8, -7)}Q${at(16, -4)} ${at(16, 10)}L${at(13, 64)}L${at(8.5, 64)}L${at(10.5, 14)}Z`, { fill: s ?? clothes.white }) +
      soft(path(at)([0, -6], [7.5, 14], [5.5, 64]), c) +
      dots(
        at,
        [
          [5.5, 37],
          [5.2, 48],
          [5, 58],
        ],
        3.6,
      ) +
      line(path(at)([-10, 42], [0, 42], [0, 54], [-10, 54]) + 'Z', { w: 2.2 }) +
      soft(path(at)([-10, 45], [0, 45]), c) +
      ribs(at, -11, 2, 59, 64, c),
  },
  turtle: {
    sleeve: 'long',
    rib: true,
    front: (at, c) => line(`M${at(-8, -5)}Q${at(0, 0)} ${at(8, -5)}`) + ribs(at, -12, 12, 6, 52, c, 6) + line(path(at)([-16.5, 56], [16.5, 56])) + ribs(at, -12, 12, 58.5, 63, c),
    side: (at, c) => sideHem(at, c) + ribs(at, -9, -9, 34, 52, c) + ribs(at, -3, -3, 42, 52, c) + ribs(at, 9, 13, 8, 52, c) + line(`M${at(-6, -5)}Q${at(1, -1)} ${at(7, -5)}`),
  },
  vest: {
    sleeve: 'long',
    arm: clothes.white,
    front: (at, c) =>
      [16, 31, 46]
        .map(
          (v) =>
            line(`M${at(-20 + v * 0.08, v)}Q${at(-10, v + 4)} ${at(-2, v)}M${at(2, v)}Q${at(10, v + 4)} ${at(20 - v * 0.08, v)}`, { w: 2.4 }) +
            soft(`M${at(-16 + v * 0.05, v + 5)}Q${at(-10, v + 7.5)} ${at(-6, v + 6)}M${at(16 - v * 0.05, v + 5)}Q${at(10, v + 7.5)} ${at(6, v + 6)}`, c),
        )
        .join('') +
      line(path(at)([-10, -7], [-9, 1], [0, 4], [9, 1], [10, -7]), { fill: c }) +
      soft(path(at)([-6, -5], [-5.5, 1]) + path(at)([6, -5], [5.5, 1]), c) +
      line(path(at)([0, 3], [0, 64]), { w: 5 }) +
      line(path(at)([0, 5], [0, 63]), { w: 1.6, stroke: clothes.white, dash: '1.5 2.6' }) +
      line(path(at)([0, 9], [0, 14]), { w: 3, stroke: palette.yellow[100] }) +
      line(path(at)([-15, 38], [-11, 48]) + path(at)([15, 38], [11, 48]), { w: 2.4 }),
    side: (at, c) =>
      [16, 31, 46].map((v) => line(`M${at(-15.5 + v * 0.05, v)}Q${at(-3, v + 4)} ${at(9, v)}`, { w: 2.4 }) + soft(`M${at(-12, v + 6)}Q${at(-6, v + 8)} ${at(-1, v + 7)}`, c)).join('') +
      line(path(at)([-7, -7], [-6, 0], [8, 2], [8, -7]), { fill: c }) +
      line(`M${at(9, 1)}Q${at(12, 8)} ${at(10, 64)}`, { w: 4.5 }) +
      line(`M${at(9.3, 3)}Q${at(12, 8)} ${at(10, 62)}`, { w: 1.5, stroke: clothes.white, dash: '1.5 2.6' }),
  },
  overalls: {
    sleeve: 'short',
    pants: clothes.denim,
    front: (at, c, s) =>
      neck(at, c) +
      line(path(at)([-11, 18], [11, 18], [12, 40], [17, 64], [-17, 64], [-12, 40]) + 'Z', { fill: s ?? clothes.denim }) +
      stitch(path(at)([-9, 21], [9, 21]) + path(at)([-9, 21], [-10, 40], [-14, 61]) + path(at)([9, 21], [10, 40], [14, 61])) +
      line(path(at)([-9.5, 19], [-13, -4]) + path(at)([9.5, 19], [13, -4]), { w: 7.5 }) +
      line(path(at)([-9.5, 18], [-12.8, -3]) + path(at)([9.5, 18], [12.8, -3]), { w: 3.6, stroke: s ?? clothes.denim }) +
      dots(
        at,
        [
          [-9.3, 20],
          [9.3, 20],
        ],
        7,
      ) +
      dots(
        at,
        [
          [-9.3, 20],
          [9.3, 20],
        ],
        3.6,
        palette.yellow[100],
      ) +
      line(path(at)([-6, 27], [6, 27], [6, 36], [0, 39], [-6, 36]) + 'Z', { w: 2.2 }) +
      stitch(path(at)([-4, 29.5], [4, 29.5])) +
      line(path(at)([-14, 47], [14, 47]), { w: 2.2 }) +
      line(path(at)([-14.5, 64.5], [14.5, 64.5]), { w: 4.5, stroke: s ?? clothes.denim, cap: 'butt' }),
    side: (at, c, s) =>
      sideNeck(at, c) +
      line(`M${at(6, 18)}L${at(15, 18)}L${at(13, 64)}L${at(-13, 64)}L${at(-13.5, 46)}Q${at(3, 46)} ${at(6, 18)}Z`, { fill: s ?? clothes.denim }) +
      stitch(`M${at(-11, 49)}Q${at(5, 48)} ${at(8.5, 21)}`) +
      line(path(at)([9, 19], [-1, -4]), { w: 7 }) +
      line(path(at)([9, 18], [-0.7, -3]), { w: 3.2, stroke: s ?? clothes.denim }) +
      dots(at, [[9.3, 20]], 7) +
      dots(at, [[9.3, 20]], 3.6, palette.yellow[100]) +
      dots(
        at,
        [
          [-3, 53],
          [-3, 59],
        ],
        3.2,
      ),
  },
  apron: {
    sleeve: 'long',
    front: (at, c) =>
      folds(at, c, 1.1) +
      line(path(at)([-9, 10], [-6, -6]) + path(at)([9, 10], [6, -6])) +
      line(path(at)([-9, 10], [9, 10], [15, 34], [15, 64], [-15, 64], [-15, 34]) + 'Z', { fill: accent }) +
      stitch(path(at)([-7.5, 13], [7.5, 13]) + path(at)([-12.5, 61], [12.5, 61]), tone(accent)) +
      line(path(at)([-17, 33], [17, 33]), { w: 2.4 }) +
      line(path(at)([-9, 41], [9, 41], [9, 54], [-9, 54]) + 'Z', { w: 2.2 }) +
      line(path(at)([0, 41], [0, 54]), { w: 1.8, stroke: tone(accent) }) +
      line(path(at)([4, 43], [5, 35]), { w: 3.4 }) +
      line(path(at)([4.2, 42], [5, 36.5]), { w: 1.4, stroke: palette.red[100] }) +
      soft(`M${at(-5, 16)}Q${at(-7, 23)} ${at(-10, 28)}`, accent),
    side: (at) =>
      line(path(at)([7, 10], [2, -6]), { w: 4 }) +
      line(`M${at(5, 10)}L${at(15, 10)}L${at(13, 64)}L${at(-7, 64)}Q${at(-8, 40)} ${at(-3, 34)}Q${at(4, 28)} ${at(5, 10)}Z`, { fill: accent }) +
      line(path(at)([-14.5, 35], [14, 35]), { w: 5 }) +
      line(path(at)([-14, 35], [13.5, 35]), { w: 1.8, stroke: tone(accent) }) +
      line(`M${at(-14, 35)}Q${at(-23, 28)} ${at(-22, 36)}Q${at(-21, 41)} ${at(-14, 35)}ZM${at(-14, 36)}L${at(-21, 48)}M${at(-14, 36)}L${at(-16, 50)}`, { fill: accent, w: 2.4 }) +
      line(path(at)([12, 43], [3, 43], [3, 54], [12, 54]), { w: 2.2 }) +
      stitch(path(at)([-3, 61], [11, 61]), tone(accent)),
  },
  scrubs: {
    sleeve: 'short',
    front: (at, c) =>
      folds(at, c) +
      line(path(at)([-9, -6], [0, 12], [9, -6])) +
      line(path(at)([-12.5, -4], [0, 18], [12.5, -4]), { w: 1.8, stroke: tone(c) }) +
      line(path(at)([5, 22], [14, 22], [14, 32], [5, 32]) + 'Z', { w: 2.2 }) +
      soft(path(at)([5, 25], [14, 25]), c) +
      line(path(at)([8, 27], [8, 18]), { w: 3 }) +
      line(path(at)([8, 21], [8, 18]), { w: 1.4, stroke: palette.red[100] }) +
      soft(path(at)([-16, 59], [16, 59]), c, { dash: '3 2.5' }) +
      line(path(at)([-13, 38], [-6, 38], [-6, 49], [-13, 49]), { w: 2.2 }) +
      line(path(at)([13, 38], [6, 38], [6, 49], [13, 49]), { w: 2.2 }),
    side: (at, c) =>
      sideFolds(at, c) +
      line(path(at)([-4, -6], [9, 9], [7, -6])) +
      soft(path(at)([-7, -5], [9, 14]), c) +
      line(path(at)([13, 40], [4, 40], [4, 51], [12.5, 51]), { w: 2.2 }) +
      soft(path(at)([-12.5, 59], [12.5, 59]), c, { dash: '3 2.5' }),
  },
} satisfies Record<string, Top>

export type TopName = keyof typeof TOPS
export const tops: Record<TopName, Top> = TOPS
