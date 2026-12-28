import type { Figure } from './pose.ts'
import { line, n, pt } from '../pen.ts'
const shoulder = ({ sx, sy, half: [top], neckAt }: Figure) => `M${n(sx - neckAt)} ${n(sy - 7)}C${n(sx - neckAt - 5)} ${n(sy - 5)} ${n(sx - top)} ${n(sy - 4)} ${n(sx - top)} ${n(sy + 10)}`
/** The outline of the body, from the neck around the hem and back */
export const outline = (fig: Figure) => {
  const {
    hx,
    hy,
    sx,
    sy,
    half: [top, hem],
    neckAt,
  } = fig
  return `${shoulder(fig)}L${n(hx - hem)} ${n(hy + 5)}H${n(hx + hem)}L${n(sx + top)} ${n(sy + 10)}C${n(sx + top)} ${n(sy - 4)} ${n(sx + neckAt + 5)} ${n(sy - 5)} ${n(sx + neckAt)} ${n(sy - 7)}Z`
}
/** The back of the body down to the armpit, for an arm that is drawn over it */
export const backLine = (fig: Figure) => {
  const {
    hx,
    hy,
    sx,
    sy,
    half: [top, hem],
  } = fig
  return line(`${shoulder(fig)}L${n(sx - top + (hx - hem - sx + top) * 0.35)} ${n(sy + 10 + (hy + 5 - sy - 10) * 0.35)}`)
}
export const torso = (fig: Figure) => line(outline(fig), { fill: fig.color })
/** What the top has on it, such as buttons and pockets */
export const details = ({ hx, sx, sy, side, wear, color, second, far, arms }: Figure) => {
  const at = (u: number, v: number) => pt([sx + ((hx - sx) * v) / 60 + u, sy + v])
  if (!side) return wear.front(at, color, second)
  const covered = !far[0] && arms[0].shape !== 'none' && arms[0].hand[0] > 10 && arms[0].hand[1] < 118
  return wear.side(at, color, second, covered)
}
