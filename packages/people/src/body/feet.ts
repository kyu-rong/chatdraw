import type { Point } from '../pen.ts'
import type { Figure } from './pose.ts'
import { colors, palette } from '@chatdraw/colors'
import { line, n, pt } from '../pen.ts'
const degrees = ([x, y]: Point, [a, b]: Point) => (Math.atan2(b - y, a - x) * 180) / Math.PI
const skate = ({ knees, ankles, toes }: Figure, i: 0 | 1) => {
  const j = [knees[i], ankles[i]] as const,
    a = degrees(j[0], j[1]) - 90,
    flat = ankles[i][1] >= Math.max(ankles[0][1], ankles[1][1])
  return `<g transform="translate(${pt(j[1])}) rotate(${flat ? 0 : n(a)}) scale(${toes[i]} 1)">${line('M-10 -13H10V-2L18 2Q22 4 21 9H-10Z', { fill: palette.white })}${line('M-10 -8H10', { w: 2, stroke: colors.metal })}${line('M4 -3l5 -2M6 0l5 -2', { w: 1.8 })}${line('M-10 11H21', { w: 5 })}${[-5, 15].map((x) => `<circle cx="${x}" cy="17" r="5" fill="${palette.red[300]}" stroke="${colors.outline}" stroke-width="3"/>`).join('')}</g>`
}
/** A shoe from the cuff down. On the ground it is level, in the air it follows the shin. */
const shoe = ({ ankles, knees, toes, heel, side }: Figure, i: 0 | 1) => {
  const [x, y] = ankles[i],
    a = degrees(knees[i], [x, y]) - 90,
    o = ankles[i === 0 ? 1 : 0],
    drop = o[1] - y,
    behind = side && drop > 1 && drop < 10 && toes[i] * (o[0] - x) > 18 && o[1] > 200,
    turn = heel === i ? 72 : behind ? (Math.asin(Math.min(0.95, (drop + 8.5) / 19.9)) * 180) / Math.PI - 25.3 : y > 192 || Math.abs(a) < 35 ? 0 : a * 0.8
  return `<g transform="translate(${pt([x, y])}) rotate(${n(turn)}) scale(${toes[i]} 1)">${line('M-7.500 -2.500H7Q8 1 13 2Q18.500 3.500 18 8.500H-7.500Z', { fill: palette.gray[700] })}${line('M-6 5.500H16', { w: 1.6, stroke: colors.metalShadow })}</g>`
}
/** The foot goes around the shin, so that no line runs across the ankle. */
const bareFoot = ({ ankles, toes, skin }: Figure, i: 0 | 1, shin: string) => {
  const [x, y] = ankles[i],
    d = toes[i],
    foot = `M${n(x)} ${n(y + 2.6)}L${n(x + 11 * d)} ${n(y + 3)}`
  return (
    line(foot, { w: 11.5 }) +
    shin +
    line(foot, { w: 5.5, stroke: skin }) +
    line(`M${n(x)} ${n(y)}h.1`, { w: 9.6, stroke: skin }) +
    line(`M${n(x + 10 * d)} ${n(y + 4)}v3M${n(x + 13.5 * d)} ${n(y + 4)}v2.500`, { w: 1.3 })
  )
}
/** Both shins with what is on the feet */
export const withFeet = (fig: Figure, shins: [string, string]) => {
  if (fig.shoes === 'bare') return bareFoot(fig, 0, shins[0]) + bareFoot(fig, 1, shins[1])
  if (fig.skates) return shins.join('') + skate(fig, 1) + skate(fig, 0)
  return shins.join('') + ([0, 1] as const).map((i) => (fig.plaster === i || fig.shoes === 'none' ? '' : shoe(fig, i))).join('')
}
