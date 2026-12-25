import { lookSchema, turn, type Box, type Doc, type Look, type Node } from '@any-draw/core'
import type { Boxy, Point } from './gesture.ts'

/** 편집할 때 쓰는 도형의 크기, 자리, 꾸밈 계산 */

export const MIN = 16
/** 끌지 않고 누르기만 했을 때의 크기 */
export const PRESET: Record<Boxy, { w: number; h: number }> = { rect: { w: 176, h: 72 }, pill: { w: 176, h: 56 }, ellipse: { w: 176, h: 96 }, diamond: { w: 184, h: 120 } }
export const FIRST_COLUMNS = ['id bigint PK']
/** DB 설계에서 네모를 그리면 테이블이 된다. 어디를 눌러도 잡히도록 속을 채운다. */
export const newTable = (doc: Doc) => doc.meta.template === 'erd' && { columns: FIRST_COLUMNS, fill: undefined }
export const boxy = (n: Node): Boxy => (!n.shape || n.shape === 'text' ? 'rect' : n.shape)
/** 속이 비어 뒤가 보이는 도형. 글자는 테두리가 없어도 속이 빈 것으로 보지 않는다. */
export const hollow = (n: Node) => n.fill === 'none' && n.shape !== 'text'
export const within = (p: Point, b: Box, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad
export const touching = (a: Box, b: Box, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad
export const middle = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })
export const spin = (p: Point, c: Point, angle: number): Point => {
  const [x, y] = turn([p.x, p.y], [c.x, c.y], angle)
  return { x, y }
}
export const around = (boxes: Box[]): Box => {
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))]
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }
}
const LOOK = Object.keys(lookSchema.shape) as (keyof Look)[]
export const lookOf = (item: Look): Look => Object.fromEntries(LOOK.filter((k) => item[k] !== undefined).map((k) => [k, item[k]]))

/** 화면과 선택에서 영역을 다른 것과 구별하는 이름 */
export const zoneOf = (id: string | undefined) => (id?.startsWith('zone:') ? id.slice(5) : undefined)

export const presetOf = (shape: Boxy, center: Point): Box => {
  const { w, h } = PRESET[shape]
  return { x: Math.round(center.x - w / 2), y: Math.round(center.y - h / 2), w, h }
}
