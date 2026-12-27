import { C, INK, line, W } from './pen.mjs'
const ball = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${INK}" stroke-width="${W}"/>`
export const DENIM = '#8fb0de',
  NAVY = '#4a6291',
  WHITE = '#fff'

/** The cloth a little darker, or lighter when it is already dark. Folds and seams use it, so they stay quiet next to the ink. */
export const tone = (c) => {
  const v = [1, 3, 5].map((i) => parseInt((c.length === 4 ? '#' + [...c.slice(1)].map((x) => x + x).join('') : c).slice(i, i + 2), 16)),
    dark = v[0] * 0.3 + v[1] * 0.6 + v[2] * 0.1 < 125
  return (
    '#' +
    v
      .map((x) =>
        Math.round(dark ? x + (255 - x) * 0.25 : x * (0.5 + (0.36 * x) / 255))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
const path =
  (at) =>
  (...p) =>
    'M' + p.map(([u, v]) => at(u, v)).join('L')
const soft = (d, c, o = {}) => line(d, { w: 1.8, stroke: tone(c), ...o })
const stitch = (d, c = '#fff') => line(d, { w: 1.5, stroke: c, dash: '2.6 2.8' })
const dots = (at, list, w = 4, c = INK) => list.map(([u, v]) => line(`M${at(u, v)}l.1 0`, { w, stroke: c })).join('')
/** Ribs between two heights, as at a hem */
const ribs = (at, from, to, v0, v1, c, step = 4) => {
  let d = ''
  for (let u = from; u <= to + 0.01; u += step) d += `M${at(u, v0)}L${at(u, v1)}`
  return soft(d, c)
}
const neck = (at, c, l = -9, r = 9, deep = 3) => line(`M${at(l, -5)}Q${at((l + r) / 2, deep)} ${at(r, -5)}`) + soft(`M${at(l - 3, -3.5)}Q${at((l + r) / 2, deep + 7)} ${at(r + 3, -3.5)}`, c)
/** A column of knitted cables */
const cable = (at, u, from, to, c) => {
  let d = ''
  for (let v = from; v < to; v += 8) d += `M${at(u - 3, v)}Q${at(u + 3, v + 2)} ${at(u + 3, v + 6)}M${at(u + 3, v)}Q${at(u - 3, v + 2)} ${at(u - 3, v + 6)}`
  return soft(d, c)
}
const folds = (at, c, k = 1) => soft(`M${at(-13.5 * k, 45)}Q${at(-9 * k, 47)} ${at(-7 * k, 52)}M${at(14 * k, 37)}Q${at(9 * k, 40)} ${at(7 * k, 46)}`, c)
/** Each top knows its sleeves and what is drawn on the body. at(u, v) follows the lean of the body: u across from the middle, v down from the shoulders. */
export const tops = {
  sweater: {
    sleeve: 'long',
    rib: true,
    on: (at, c) => neck(at, c) + cable(at, -6, 16, 52, c) + cable(at, 6, 16, 52, c) + soft(`M${at(0, 14)}L${at(0, 54)}`, c) + line(path(at)([-16.5, 56], [16.5, 56])) + ribs(at, -12, 12, 58.5, 63, c),
  },
  tee: {
    sleeve: 'short',
    on: (at, c) =>
      neck(at, c) +
      soft(path(at)([-15.5, 60], [15.5, 60]), c, { dash: '3 2.5' }) +
      folds(at, c) +
      line(path(at)([4, 18], [13, 18], [13, 26], [8.5, 29], [4, 26]) + 'Z', { w: 2.2 }) +
      soft(path(at)([5, 20.5], [12, 20.5]), c),
  },
  plain: { sleeve: 'short', on: (at, c) => neck(at, c) + soft(path(at)([-15.5, 60], [15.5, 60]), c, { dash: '3 2.5' }) + folds(at, c) },
  jacket: { sleeve: 'long', on: (at, c) => neck(at, c) + folds(at, c) },
  stripe: {
    sleeve: 'long',
    bands: true,
    rib: true,
    on: (at, c, a, s) =>
      [23, 35, 47].map((v) => line(path(at)([-21.2 + v * 0.1, v], [21.2 - v * 0.1, v]), { w: 4, stroke: s ?? INK, cap: 'butt' })).join('') + neck(at, c) + ribs(at, -12, 12, 59, 63, c),
  },
  shirt: {
    sleeve: 'long',
    cuff: WHITE,
    on: (at, c) =>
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
      line(path(at)([0, 6], [-11, -7], [-14, 6], [-6, 10]) + 'Z', { fill: WHITE }) +
      line(path(at)([0, 6], [11, -7], [14, 6], [6, 10]) + 'Z', { fill: WHITE }) +
      soft(path(at)([-11, 4], [-6, 7]) + path(at)([11, 4], [6, 7]), WHITE),
  },
  hoodie: {
    sleeve: 'long',
    hood: true,
    rib: true,
    on: (at, c) =>
      line(`M${at(-8, -7)}Q${at(-5, 5)} ${at(0, 8)}Q${at(5, 5)} ${at(8, -7)}Z`, { fill: tone(c) }) +
      line(`M${at(-8, -7)}Q${at(-5, 5)} ${at(0, 8)}Q${at(5, 5)} ${at(8, -7)}L${at(15, -6)}Q${at(12, 9)} ${at(0, 17)}Q${at(-12, 9)} ${at(-15, -6)}Z`, { fill: c, w: 2.6 }) +
      line(path(at)([0, 8], [0, 17]), { w: 2.2 }) +
      line(path(at)([-6, 14], [-6, 24]) + path(at)([6, 14], [6, 22]), { w: 2.2, stroke: INK }) +
      line(path(at)([-6, 23], [-6, 26]) + path(at)([6, 21], [6, 24]), { w: 4 }) +
      line(path(at)([-9, 37], [9, 37], [14, 54], [-14, 54]) + 'Z') +
      soft(path(at)([-7, 40], [-10.5, 51]) + path(at)([7, 40], [10.5, 51]), c, { dash: '2.6 2.4' }) +
      line(path(at)([-16.5, 57], [16.5, 57]), { w: 2.2 }) +
      ribs(at, -12, 12, 59.5, 63, c),
  },
  suit: {
    sleeve: 'long',
    cuff: WHITE,
    buttons: true,
    on: (at, c, accent) =>
      line(path(at)([-9, -6], [0, 32], [9, -6]) + 'Z', { fill: WHITE }) +
      line(path(at)([-3, 3], [3, 3], [4.5, 20], [0, 28], [-4.5, 20]) + 'Z', { fill: accent, w: 2.4 }) +
      soft(path(at)([-3.5, 14], [2, 10]) + path(at)([-4, 21], [4, 15]), accent) +
      line(path(at)([-3.5, -2], [3.5, -2], [2, 4], [-2, 4]) + 'Z', { fill: accent, w: 2.4 }) +
      line(path(at)([-9, -7], [-2, -2], [-6, 5]) + path(at)([9, -7], [2, -2], [6, 5]), { w: 2.2, fill: WHITE }) +
      line(path(at)([-9, -6], [-16, 7], [-11, 10], [-14, 14], [0, 33]) + path(at)([9, -6], [16, 7], [11, 10], [14, 14], [0, 33], [0, 64])) +
      dots(at, [
        [4, 40],
        [4, 50],
      ]) +
      soft(path(at)([-9, 34], [-8, 54]) + path(at)([10, 34], [9, 54]), c) +
      line(path(at)([-15, 46], [-7, 47]) + path(at)([15, 46], [8, 47]), { w: 2.4 }) +
      line(path(at)([9, 20], [11, 17], [13, 20], [15, 17.5], [15.5, 22], [9, 22.5]) + 'Z', { fill: accent, w: 1.8 }),
  },
  cardigan: {
    sleeve: 'long',
    rib: true,
    on: (at, c, a, s) =>
      line(path(at)([-8, -6], [-5, 64], [5, 64], [8, -6]) + 'Z', { fill: s ?? WHITE }) +
      soft(`M${at(-7, -4)}Q${at(0, 6)} ${at(7, -4)}M${at(-2, 36)}Q${at(0, 44)} ${at(-1, 54)}`, s ?? WHITE) +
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
  },
  turtle: {
    sleeve: 'long',
    rib: true,
    on: (at, c) => line(`M${at(-8, -5)}Q${at(0, 0)} ${at(8, -5)}`) + ribs(at, -12, 12, 6, 52, c, 6) + line(path(at)([-16.5, 56], [16.5, 56])) + ribs(at, -12, 12, 58.5, 63, c),
  },
  vest: {
    sleeve: 'long',
    arm: WHITE,
    on: (at, c) =>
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
      line(path(at)([0, 5], [0, 63]), { w: 1.6, stroke: WHITE, dash: '1.5 2.6' }) +
      line(path(at)([0, 9], [0, 14]), { w: 3, stroke: C.yellow }) +
      line(path(at)([-15, 38], [-11, 48]) + path(at)([15, 38], [11, 48]), { w: 2.4 }),
  },
  overalls: {
    sleeve: 'short',
    pants: DENIM,
    on: (at, c, a, s) =>
      neck(at, c) +
      line(path(at)([-11, 18], [11, 18], [12, 40], [17, 64], [-17, 64], [-12, 40]) + 'Z', { fill: s ?? DENIM }) +
      stitch(path(at)([-9, 21], [9, 21]) + path(at)([-9, 21], [-10, 40], [-14, 61]) + path(at)([9, 21], [10, 40], [14, 61])) +
      line(path(at)([-9.5, 19], [-13, -4]) + path(at)([9.5, 19], [13, -4]), { w: 7.5 }) +
      line(path(at)([-9.5, 18], [-12.8, -3]) + path(at)([9.5, 18], [12.8, -3]), { w: 3.6, stroke: s ?? DENIM }) +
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
        C.yellow,
      ) +
      line(path(at)([-6, 27], [6, 27], [6, 36], [0, 39], [-6, 36]) + 'Z', { w: 2.2 }) +
      stitch(path(at)([-4, 29.5], [4, 29.5])) +
      line(path(at)([-14, 47], [14, 47]), { w: 2.2 }) +
      line(path(at)([-14.5, 64.5], [14.5, 64.5]), { w: 4.5, stroke: s ?? DENIM, cap: 'butt' }),
  },
  apron: {
    sleeve: 'long',
    on: (at, c, accent) =>
      folds(at, c, 1.1) +
      line(path(at)([-9, 10], [-6, -6]) + path(at)([9, 10], [6, -6])) +
      line(path(at)([-9, 10], [9, 10], [15, 34], [15, 64], [-15, 64], [-15, 34]) + 'Z', { fill: accent }) +
      stitch(path(at)([-7.5, 13], [7.5, 13]) + path(at)([-12.5, 61], [12.5, 61]), tone(accent)) +
      line(path(at)([-17, 33], [17, 33]), { w: 2.4 }) +
      line(path(at)([-9, 41], [9, 41], [9, 54], [-9, 54]) + 'Z', { w: 2.2 }) +
      line(path(at)([0, 41], [0, 54]), { w: 1.8, stroke: tone(accent) }) +
      line(path(at)([4, 43], [5, 35]), { w: 3.4 }) +
      line(path(at)([4.2, 42], [5, 36.5]), { w: 1.4, stroke: C.pink }) +
      soft(`M${at(-5, 16)}Q${at(-7, 23)} ${at(-10, 28)}`, accent),
  },
  scrubs: {
    sleeve: 'short',
    on: (at, c) =>
      folds(at, c) +
      line(path(at)([-9, -6], [0, 12], [9, -6])) +
      line(path(at)([-12.5, -4], [0, 18], [12.5, -4]), { w: 1.8, stroke: tone(c) }) +
      line(path(at)([5, 22], [14, 22], [14, 32], [5, 32]) + 'Z', { w: 2.2 }) +
      soft(path(at)([5, 25], [14, 25]), c) +
      line(path(at)([8, 27], [8, 18]), { w: 3 }) +
      line(path(at)([8, 21], [8, 18]), { w: 1.4, stroke: C.pink }) +
      soft(path(at)([-16, 59], [16, 59]), c, { dash: '3 2.5' }) +
      line(path(at)([-13, 38], [-6, 38], [-6, 49], [-13, 49]), { w: 2.2 }) +
      line(path(at)([13, 38], [6, 38], [6, 49], [13, 49]), { w: 2.2 }),
  },
}
/** The same tops seen from the side. at(x, v): x from the back (-16) to the front (16). The opening stays at the front edge, clear of the shoulder. */
const sideFolds = (at, c) => soft(`M${at(-8.5, 41)}Q${at(-4, 43)} ${at(-2, 49)}M${at(-8, 50)}Q${at(-4, 52)} ${at(-3, 56)}`, c)
const sideNeck = (at, c) => neck(at, c, -6, 7, 2)
const sideHem = (at, c) => line(path(at)([-13, 57], [13, 57])) + ribs(at, -10, 10, 59.5, 63, c)
export const sides = {
  sweater: (at, a, c) => sideHem(at, c) + sideNeck(at, c) + cable(at, 7.5, 34, 50, c) + cable(at, -7.5, 34, 50, c),
  jacket: (at, a, c) => sideNeck(at, c) + sideFolds(at, c),
  plain: (at, a, c) => sides.tee(at, a, c),
  tee: (at, a, c) => sideNeck(at, c) + sideFolds(at, c) + soft(path(at)([-12.5, 60], [12.5, 60]), c, { dash: '3 2.5' }),
  turtle: (at, a, c) => sideHem(at, c) + ribs(at, -9, -9, 34, 52, c) + ribs(at, -3, -3, 42, 52, c) + ribs(at, 9, 13, 8, 52, c) + line(`M${at(-6, -5)}Q${at(1, -1)} ${at(7, -5)}`),
  stripe: (at, a, c, s) =>
    [14, 26, 38, 50].map((v) => line(path(at)([-15.1 + v * 0.055, v], [15.1 - v * 0.055, v]), { w: 4, stroke: s ?? INK, cap: 'butt' })).join('') + sideNeck(at, c) + ribs(at, -10, 10, 59, 63, c),
  shirt: (at, a, c, s, covered) =>
    sideFolds(at, c) +
    line(path(at)([covered ? 8.5 : 9.3, covered ? 40 : 7], [7.5, 64]), { w: 2.2 }) +
    dots(
      at,
      [
        ...(covered
          ? []
          : [
              [12.6, 17],
              [12, 30],
            ]),
        [11.3, 44],
        [10.8, 55],
      ],
      3.2,
    ) +
    line(path(at)([-1, -7], [8, -7], [12, 6], [3, 5]) + 'Z', { fill: WHITE }) +
    soft(path(at)([4, 2.5], [9, 3.5]), WHITE),
  hoodie: (at, a, c) =>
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
  suit: (at, a, c) =>
    line(`M${at(1, -7)}L${at(8, -7)}Q${at(16, -4)} ${at(16, 10)}L${at(15, 30)}Z`, { fill: WHITE }) +
    line(path(at)([1, -7], [15, 31])) +
    line(path(at)([1, -7], [1.5, 7], [5.5, 7.5], [4.5, 11.5], [15, 31]), { w: 2 }) +
    dots(at, [
      [9, 40],
      [9, 50],
    ]) +
    line(path(at)([-6, 46], [3, 47], [3, 50], [-6, 49]) + 'Z', { w: 2 }) +
    soft(path(at)([-12.5, 28], [-11, 62]), c),
  cardigan: (at, a, c, s) =>
    line(`M${at(3, -7)}L${at(8, -7)}Q${at(16, -4)} ${at(16, 10)}L${at(13, 64)}L${at(8.5, 64)}L${at(10.5, 14)}Z`, { fill: s ?? WHITE }) +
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
  vest: (at, a, c) =>
    [16, 31, 46].map((v) => line(`M${at(-15.5 + v * 0.05, v)}Q${at(-3, v + 4)} ${at(9, v)}`, { w: 2.4 }) + soft(`M${at(-12, v + 6)}Q${at(-6, v + 8)} ${at(-1, v + 7)}`, c)).join('') +
    line(path(at)([-7, -7], [-6, 0], [8, 2], [8, -7]), { fill: c }) +
    line(`M${at(9, 1)}Q${at(12, 8)} ${at(10, 64)}`, { w: 4.5 }) +
    line(`M${at(9.3, 3)}Q${at(12, 8)} ${at(10, 62)}`, { w: 1.5, stroke: WHITE, dash: '1.5 2.6' }),
  overalls: (at, a, c, s) =>
    sideNeck(at, c) +
    line(`M${at(6, 18)}L${at(15, 18)}L${at(13, 64)}L${at(-13, 64)}L${at(-13.5, 46)}Q${at(3, 46)} ${at(6, 18)}Z`, { fill: s ?? DENIM }) +
    stitch(`M${at(-11, 49)}Q${at(5, 48)} ${at(8.5, 21)}`) +
    line(path(at)([9, 19], [-1, -4]), { w: 7 }) +
    line(path(at)([9, 18], [-0.7, -3]), { w: 3.2, stroke: s ?? DENIM }) +
    dots(at, [[9.3, 20]], 7) +
    dots(at, [[9.3, 20]], 3.6, C.yellow) +
    dots(
      at,
      [
        [-3, 53],
        [-3, 59],
      ],
      3.2,
    ),
  apron: (at, a) =>
    line(path(at)([7, 10], [2, -6]), { w: 4 }) +
    line(`M${at(5, 10)}L${at(15, 10)}L${at(13, 64)}L${at(-7, 64)}Q${at(-8, 40)} ${at(-3, 34)}Q${at(4, 28)} ${at(5, 10)}Z`, { fill: a }) +
    line(path(at)([-14.5, 35], [14, 35]), { w: 5 }) +
    line(path(at)([-14, 35], [13.5, 35]), { w: 1.8, stroke: tone(a) }) +
    line(`M${at(-14, 35)}Q${at(-23, 28)} ${at(-22, 36)}Q${at(-21, 41)} ${at(-14, 35)}ZM${at(-14, 36)}L${at(-21, 48)}M${at(-14, 36)}L${at(-16, 50)}`, { fill: a, w: 2.4 }) +
    line(path(at)([12, 43], [3, 43], [3, 54], [12, 54]), { w: 2.2 }) +
    stitch(path(at)([-3, 61], [11, 61]), tone(a)),
  scrubs: (at, a, c) =>
    sideFolds(at, c) +
    line(path(at)([-4, -6], [9, 9], [7, -6])) +
    soft(path(at)([-7, -5], [9, 14]), c) +
    line(path(at)([13, 40], [4, 40], [4, 51], [12.5, 51]), { w: 2.2 }) +
    soft(path(at)([-12.5, 59], [12.5, 59]), c, { dash: '3 2.5' }),
}
/** Colors that go together for the everyday clothes: the cloth, then the second color (stripes, the shirt inside a cardigan, the sleeves under a vest, the denim). */
export const hues = {
  white: '#ffffff',
  cream: '#fff1d6',
  oat: '#e8d6b8',
  gray: '#c6cad1',
  charcoal: '#5d636f',
  navy: NAVY,
  sky: '#cfe0ff',
  blue: '#7fa3dc',
  mint: '#c9e8d0',
  sage: '#a9c49d',
  forest: '#4f8265',
  butter: '#ffe08a',
  mustard: '#edb944',
  peach: '#ffcfc6',
  coral: '#f08f7a',
  burgundy: '#a8505f',
  lilac: '#e0d6ff',
  purple: '#9a84d6',
  brown: '#a57c58',
  olive: '#8d9663',
  khaki: '#d3b88c',
}
const h = hues
export const colorways = {
  sweater: [[h.sky], [h.cream], [h.oat], [h.gray], [h.navy], [h.forest], [h.mustard], [h.burgundy], [h.peach], [h.lilac]],
  tee: [[h.butter], [h.white], [h.charcoal], [h.navy], [h.sky], [h.mint], [h.coral], [h.peach], [h.lilac], [h.olive]],
  stripe: [
    [h.butter],
    [h.white, h.navy],
    [h.white, h.coral],
    [h.cream, h.forest],
    [h.navy, h.white],
    [h.sky, h.white],
    [h.peach, h.burgundy],
    [h.gray, h.charcoal],
    [h.mint, h.forest],
    [h.lilac, h.purple],
  ],
  shirt: [[h.sky], [h.white], [h.peach], [h.mint], [h.butter], [h.lilac], [h.blue], [h.navy], [h.khaki], [h.charcoal]],
  hoodie: [[h.lilac], [h.gray], [h.charcoal], [h.navy], [h.forest], [h.burgundy], [h.mustard], [h.cream], [h.sky], [h.coral]],
  cardigan: [[h.mint], [h.oat], [h.navy], [h.gray, h.sky], [h.burgundy, h.cream], [h.mustard], [h.peach, h.white], [h.forest, h.butter], [h.brown, h.cream], [h.lilac, h.charcoal]],
  turtle: [[h.peach], [h.cream], [h.charcoal], [h.brown], [h.forest], [h.navy], [h.mustard], [h.burgundy], [h.gray], [h.sage]],
  vest: [
    [h.peach],
    [h.navy, h.gray],
    [h.olive, h.cream],
    [h.mustard, h.navy],
    [h.charcoal, h.coral],
    [h.forest, h.oat],
    [h.sky, h.white],
    [h.burgundy, h.gray],
    [h.khaki, h.white],
    [h.purple, h.lilac],
  ],
  overalls: [[h.peach], [h.white, h.navy], [h.butter], [h.white, h.khaki], [h.coral, h.navy], [h.mint, h.charcoal], [h.cream, h.olive], [h.lilac], [h.sky, h.charcoal], [h.mustard, h.navy]],
}
/** Trousers, shorts and skirts */
export const bottoms = ['#1c1c1c', DENIM, NAVY, h.charcoal, h.gray, h.khaki, h.olive, h.brown, h.cream, h.burgundy]
const cap = 'M-21.500 0C-25 -29 25 -29 21.500 0C19 -8 12 -12 2 -11C-8 -10 -17 -10 -21.500 0Z'
const part = 'M-21.500 3C-27 -31 27 -31 21.500 3C19 -7 10 -12 0 -19C-10 -12 -19 -7 -21.500 3Z'
const bangs = 'M-21.500 4C-27 -31 27 -31 21.500 4L17.500 -8.500H-17.500Z'
/** [behind the body, over the head]. */
export const hairs = (c, side) => {
  const f = { fill: c },
    thin = c === INK ? '#5a5a5a' : INK,
    s = (d) => line(d, { w: 2.2, stroke: thin }),
    shine = s('M-12 -18q5 -5 11 -5')
  const long = 'M-24 34C-32 -36 32 -36 24 34Q12 38 0 36T-24 34Z'
  return {
    short: ['', line(cap, f) + shine],
    messy: ['', line('M-22 0C-27 -12 -24 -24 -17 -25L-16 -31L-8 -28L-2 -34L4 -28L13 -31L14 -25C24 -22 26 -10 22 0C20 -6 18 -10 14 -13L9 -8L4 -14L-2 -8L-8 -14L-13 -8C-18 -8 -20 -4 -22 0Z', f)],
    side: ['', line('M-21.500 1C-26 -30 24 -31 21.500 -1C18 -10 10 -9 -6 -15C-10 -8 -18 -8 -21.500 1Z', f) + s('M-5 -16q5 -6 14 -6')],
    fringe: ['', line('M-21.500 3C-28 -32 28 -32 21.500 3C20 -3 19 -6 17 -9L11 -7L6 -10L0 -7L-6 -10L-12 -7L-17 -9C-19 -6 -20 -2 -21.500 3Z', f) + s('M0 -21q-6 4 -7 9M0 -21q6 4 7 9')],
    pomp: [
      '',
      line('M-21 -4C-24 -14 -20 -20 -14 -22C-13 -37 20 -39 24 -23C25 -14 23 -8 21 -3C19 -10 14 -14 4 -14C-8 -14 -17 -12 -21 -4Z', f) + s('M-9 -21C-6 -29 8 -31 16 -26M-5 -18C2 -24 10 -24 17 -20'),
    ],
    buzz: ['', line('M-21 -5C-22 -26 22 -26 21 -5C15 -15 -15 -15 -21 -5Z', f)],
    bob: [line('M-24 17C-33 -34 33 -34 24 17Q12 22 0 20T-24 17Z', f), line(cap, f) + shine],
    bangs: [line('M-24 17C-33 -34 33 -34 24 17Q12 22 0 20T-24 17Z', f), line(bangs, f) + s('M-7 -10v-8M1 -10v-10M9 -10v-8')],
    long: [line(long, f), line(part, f) + s('M-3 -20q-10 4 -14 14M3 -20q10 4 14 14')],
    wavy: [line('M-22 -8C-36 2 -23 10 -31 20C-37 30 -26 32 -25 40Q-12 45 0 41T25 40C26 32 37 30 31 20C23 10 36 2 22 -8Z', f), line(part, f) + s('M-3 -20q-10 4 -14 14M3 -20q10 4 14 14')],
    tail: [line('M14 -14C34 -20 38 6 28 20C28 6 24 0 14 -4Z', f), line(cap, f) + shine],
    bun: [ball(0, -27, 8, c), line(cap, f) + shine],
    buns: [ball(-16, -22, 8, c) + ball(16, -22, 8, c), line(part, f)],
    braids: [[-1, 1].map((k) => [34, 24, 14].map((y) => ball(k * 25, y, 6, c)).join('')).join(''), line(part, f) + s('M0 -19v-3')],
    curly: [
      [
        [-20, -8],
        [-15, -19],
        [-4, -25],
        [8, -24],
        [18, -16],
        [22, -5],
        [-23, 3],
        [24, 5],
      ]
        .map(([x, y]) => ball(x, y, 7, c))
        .join(''),
      line(cap, f),
    ],
    afro: [ball(0, -8, 31, c) + s('M-21 -18q3 -7 9 -10M10 -31q8 3 12 10M-26 -2q-1 -5 1 -9'), line('M-21 -3C-20 -24 20 -24 21 -3C16 -13 -16 -13 -21 -3Z', { fill: c })],
    bald: ['', ''],
    cap: ['', line('M-21.500 -5C-22 -30 22 -30 21.500 -5Z', { fill: C.blue }) + line('M8 -10Q28 -12 37 -6Q37 -3 31 -3H8Z', { fill: '#7fa3dc' }) + line('M0 -23V-7', { w: 2.4 })],
    beanie: [
      line('M-22 12C-25 -6 25 -6 22 12Z', f),
      line('M-21 -10C-22 -36 22 -36 21 -10Z', { fill: C.pink }) +
        line('M-23 -16H23V-8H-23Z', { fill: WHITE }) +
        [-12, 0, 12].map((x) => line(`M${x} -15v6`, { w: 2.4 })).join('') +
        ball(0, -33, 5, WHITE),
    ],
    hijab: (() => {
      const s = c === INK ? C.violet : c,
        f2 = (d, o) => line(d, { fill: s, ...o }),
        fold = (d) => line(d, { w: 2, stroke: tone(s) })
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
    })(),
  }
}
/** Follows the jaw and leaves the mouth free. */
export const beard = (c, skin, look = 0, up = 0) => `<g transform="translate(${-look} ${-up})">${line('M-20.800 1C-21 30 21 30 20.800 1C18 11 11 16.500 0 16.500S-18 11 -20.800 1Z', { fill: c })}</g>`
