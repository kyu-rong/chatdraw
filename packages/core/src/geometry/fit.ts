import { isPicture, type Node } from '../model/model.ts'
import { sizing, type Theme } from '../model/themes.ts'
import { baseOf, CAPTION } from './geometry.ts'
import { balance, breaksAnywhere, textWidth, wrap } from './text.ts'

const ICON = 28
export const ICON_GAP = 10
/** How far a box may be widened to fit its text. Any more and the gap between boxes gets too small. */
const STRETCH = 64

/** Decides how the name and the note are split into lines in a box of width w. */
export function fitText(node: Node, w: number, font: Theme['font']) {
  // Round and pointed shapes have less width for text.
  const usable = node.shape === 'ellipse' ? 0.75 : node.shape === 'diamond' ? 0.55 : node.shape === 'pill' ? 0.9 : 1
  // For a diamond, usable already includes the padding.
  // The text and icon of a box that stands out grow with it.
  const zoom = node.scale === 'large' ? 1.4 : node.scale === 'wide' ? 1.2 : 1
  const scale = font.scale * zoom
  const icon = Math.round(ICON * zoom)
  const room = Math.max(24, w * usable - (node.shape === 'diamond' ? 8 : 24) - (node.icon && !isPicture(node) ? icon + ICON_GAP : 0))
  const fit = room / font.advance
  let size = 14 * scale
  // In a shape enlarged by a person, use as many lines as the height allows.
  const rows = (at: number) => (node.h ? Math.floor(((isPicture(node) ? CAPTION : node.h * usable) - 12) / (at * 1.3)) : 0)
  // If text still overflows after widening, make it smaller.
  const broken = () => node.label.split(/\s+/).some((word) => !breaksAnywhere.test(word) && textWidth(word, size) > fit)
  const tall = () => wrap(node.label, size, fit, 9).length > Math.max(2, rows(size) - (node.note ? 1 : 0))
  while ((tall() && size > 12 * scale) || (broken() && size > 10.5 * scale)) size -= 0.5
  const two = wrap(node.label, size, fit, 3).length > 1
  const small = Math.min(size, (two ? 10.5 : 11.5) * scale)
  const title = balance(node.label, size, fit, Math.max(node.note ? 2 : 3, rows(size) - (node.note ? 1 : 0)))
  const note = node.note ? balance(node.note, small, fit, 2) : []
  /** Grows when there are more lines, smaller text or cut-off text. */
  const strain = wrap(node.label, size, fit, Infinity).length + (node.note ? wrap(node.note, small, fit, Infinity).length : 0) + (14 * scale - size)
  return { room, title, note, size, small, strain, icon }
}

/** Whether no person has set the size of the box. The engine decides only the width and never touches the height. */
export const autoSized = (n: Node) => !n.pinned && !n.columns && n.h === undefined && n.scale !== 'wide' && n.shape !== 'text' && n.shape !== 'ellipse'

/** The width at which slightly widening the box saves line breaks. It must be the same in every theme, or the layout would shift. */
export function widthFor(node: Node): number {
  const strain = (w: number) => Math.max(...sizing.map(({ font }) => fitText(node, w, font).strain))
  const base = baseOf(node).w
  let [best, least] = [base, strain(base)]
  for (let w = base + 8; w <= base + STRETCH && least > (node.note ? 2 : 1); w += 8) {
    const next = strain(w)
    if (next < least) [best, least] = [w, next]
  }
  return best
}
