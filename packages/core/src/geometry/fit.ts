import type { Node } from '../model/model.ts'
import { themes, type Theme } from '../model/themes.ts'
import { baseOf } from './geometry.ts'
import { balance, breaksAnywhere, textWidth, wrap } from './text.ts'

export const ICON = 28
export const ICON_GAP = 10
/** 글자에 맞춰 넓힐 수 있는 한도. 더 넓으면 상자끼리의 간격이 모자란다. */
const STRETCH = 64

/** 폭이 w인 상자에 이름과 설명을 어떻게 나눠 적을지 정한다. */
export function fitText(node: Node, w: number, font: Theme['font']) {
  // 둥글거나 뾰족한 도형은 글자를 놓을 수 있는 폭이 좁다.
  const usable = node.shape === 'ellipse' ? 0.75 : node.shape === 'diamond' ? 0.55 : node.shape === 'pill' ? 0.9 : 1
  // 마름모는 usable에 이미 여백이 들어 있다.
  const room = Math.max(24, w * usable - (node.shape === 'diamond' ? 8 : 24) - (node.icon ? ICON + ICON_GAP : 0))
  const fit = room / font.advance
  let size = 14 * font.scale
  // 사람이 키운 도형에서는 높이가 허락하는 만큼 줄을 늘린다.
  const rows = (at: number) => (node.h ? Math.floor((node.h * usable - 12) / (at * 1.3)) : 0)
  // 폭을 넓혀도 넘칠 때는 글자를 줄인다.
  const broken = () => node.label.split(/\s+/).some((word) => !breaksAnywhere.test(word) && textWidth(word, size) > fit)
  const tall = () => wrap(node.label, size, fit, 9).length > Math.max(2, rows(size) - (node.note ? 1 : 0))
  while ((tall() && size > 12 * font.scale) || (broken() && size > 10.5 * font.scale)) size -= 0.5
  const two = wrap(node.label, size, fit, 3).length > 1
  const small = Math.min(size, (two ? 10.5 : 11.5) * font.scale)
  const title = balance(node.label, size, fit, Math.max(node.note ? 2 : 3, rows(size) - (node.note ? 1 : 0)))
  const note = node.note ? balance(node.note, small, fit, 2) : []
  /** 줄이 늘거나, 글자가 작아지거나, 잘릴수록 크다. */
  const strain = wrap(node.label, size, fit, Infinity).length + (node.note ? wrap(node.note, small, fit, Infinity).length : 0) + (14 * font.scale - size)
  return { room, title, note, size, small, strain }
}

/** 크기를 사람이 정하지 않은 상자인지. 엔진은 폭만 정하고 높이는 건드리지 않는다. */
export const autoSized = (n: Node) => !n.pinned && !n.columns && n.h === undefined && n.shape !== 'text' && n.shape !== 'ellipse'

/** 조금만 넓히면 줄바꿈이 줄어드는 상자의 폭. 테마를 바꿔도 같은 폭이어야 배치가 흔들리지 않는다. */
export function widthFor(node: Node): number {
  const strain = (w: number) => Math.max(...Object.values(themes).map(({ font }) => fitText(node, w, font).strain))
  const base = baseOf(node).w
  let [best, least] = [base, strain(base)]
  for (let w = base + 8; w <= base + STRETCH && least > (node.note ? 2 : 1); w += 8) {
    const next = strain(w)
    if (next < least) [best, least] = [w, next]
  }
  return best
}
