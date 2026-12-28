/** The cloth a little darker, or lighter when it is already dark. Folds and seams use it, so they stay quiet next to the ink. */
export const tone = (c: string) => {
  const v = [1, 3, 5].map((i) => parseInt((c.length === 4 ? '#' + [...c.slice(1)].map((x) => x + x).join('') : c).slice(i, i + 2), 16)) as [number, number, number],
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
