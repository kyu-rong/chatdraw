// The pen that everything is drawn with
import { colors } from '@chatdraw/colors'
export const W = 3

export type Point = [x: number, y: number]

export interface Ink {
  fill?: string
  stroke?: string
  w?: number
  cap?: 'butt'
  dash?: string
  /** Leaves a hole where two shapes of the path overlap */
  rule?: boolean
  /** How much the fill covers what is behind, from 0 to 1 */
  cover?: number
}

export const line = (d: string, o: Ink = {}) =>
  `<path d="${d}" fill="${o.fill ?? 'none'}"${o.cover ? ` fill-opacity="${o.cover}"` : ''} stroke="${o.stroke ?? colors.outline}" stroke-width="${o.w ?? W}"${o.cap ? ` stroke-linecap="${o.cap}"` : ''}${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${o.rule ? ' fill-rule="evenodd"' : ''}/>`
/** Numbers and points for a path, with one decimal */
export const n = (v: number) => Math.round(v * 10) / 10
export const pt = (p: Point) => p.map(n).join(' ')
/** A bar with an outline, for legs, rails and poles */
export const bar = (x1: number, y1: number, x2: number, y2: number, thick: number, c: string) =>
  line(`M${x1} ${y1}L${x2} ${y2}`, { w: thick + W }) + line(`M${x1} ${y1}L${x2} ${y2}`, { w: thick - W, stroke: c })
