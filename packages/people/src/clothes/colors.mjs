import { INK } from '../pen.mjs'
export const DENIM = '#8fb0de',
  NAVY = '#4a6291',
  WHITE = '#fff'
export const skins = ['#ffe6d5', '#f8cda9', '#e0a878', '#c98d5e', '#b0764b', '#99623f']
export const dyes = { black: INK, brown: '#7a4a2a', blond: '#f2c65a', red: '#c8552d', gray: '#b9bcc2', blue: '#5b7fd6' }
/** Cloth colors */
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
