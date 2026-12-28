// The pen that everything is drawn with
import { colors } from './colors/semantic.mjs'
export const W = 3

export const line = (d, o = {}) =>
  `<path d="${d}" fill="${o.fill ?? 'none'}" stroke="${o.stroke ?? colors.outline}" stroke-width="${o.w ?? W}"${o.cap ? ` stroke-linecap="${o.cap}"` : ''}${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${o.rule ? ' fill-rule="evenodd"' : ''}/>`
/** Numbers and points for a path, with one decimal */
export const n = (v) => Math.round(v * 10) / 10
export const pt = (p) => p.map(n).join(' ')
/** A bar with an outline, for legs, rails and poles */
export const bar = (x1, y1, x2, y2, thick, c) => line(`M${x1} ${y1}L${x2} ${y2}`, { w: thick + W }) + line(`M${x1} ${y1}L${x2} ${y2}`, { w: thick - W, stroke: c })
