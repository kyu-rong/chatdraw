import type { Figure } from './pose.ts'
import { colors, tone } from '@chatdraw/colors'
import { beard, drawHair, hairs } from '../clothes/hair.ts'
import { line, n, pt, W } from '../pen.ts'
import { eye, faces, glasses } from './faces.ts'
import { tube } from './limbs.ts'
const place = ({ cx, cy, tilt }: Figure) => `translate(${n(cx)} ${n(cy)})${tilt ? ` rotate(${tilt})` : ''}`
/** Hair that falls behind the body. Raised arms push it together. */
export const backHair = (fig: Figure) => {
  const armsUp = !fig.side && fig.bones.every((b) => b.mid[1] < fig.sy + 4)
  return `<g transform="${place(fig)}${armsUp ? ' scale(.96 .74)' : ''}">${drawHair(fig.hair, fig.dye, fig.side)[0]}</g>`
}
export const head = (fig: Figure) => {
  const { skin, look, up, face, hair, dye, side, specs, hat } = fig,
    { brow = 0.8, gaze = 3.2, wraps } = hairs[hair],
    // Looking down must not push the mouth off the chin
    down = Math.min(up + 1.5, wraps ? 2 : specs ? 1.5 : fig.beard ? 1.8 : gaze),
    move = (y: number, s: string) => `<g transform="translate(0 ${y})">${s}</g>`
  if (face === 'none') return ''
  const features = faces[face]({
    eyes: eye(-7, -1) + eye(7, -1),
    mouth: (m) => (specs ? move(2.6, m) : m),
    brow: (b) => move(specs ? -2 : brow, b),
  })
  return `<g transform="${place(fig)}"><circle r="21" fill="${skin}" stroke="${colors.outline}" stroke-width="${W}"/>${drawHair(hair, dye, side)[1]}${hat === 'cap' ? drawHair('cap')[1] : ''}<g transform="translate(${look} ${down})">${fig.beard ? beard(dye, look, down) : ''}${specs ? glasses : ''}${features}</g></g>`
}
export const neck = ({ sx, sy, cx, cy, side, wear, color, skin }: Figure) =>
  (wear.hood && !side
    ? line(`M${pt([sx - 16, sy + 1])}C${pt([sx - 23, sy - 10])} ${pt([sx - 14, sy - 19])} ${pt([sx, sy - 19])}S${pt([sx + 23, sy - 10])} ${pt([sx + 16, sy + 1])}Z`, { fill: tone(color) })
    : '') +
  tube(
    [
      [sx, sy - 4],
      [cx, cy + 16],
    ],
    11,
    skin,
  )
