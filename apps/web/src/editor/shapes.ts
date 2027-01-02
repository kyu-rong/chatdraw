import { lookSchema, turn, type Box, type Doc, type Group, type Look, type Node } from '@chatdraw/core'
import type { Boxy, Gesture, Point } from './gesture.ts'

/** Sizes, positions and styling of shapes during editing */

export const MIN = 16
/** The size when clicked without dragging */
export const PRESET: Record<Boxy, { w: number; h: number }> = { rect: { w: 176, h: 72 }, pill: { w: 176, h: 56 }, ellipse: { w: 176, h: 96 }, diamond: { w: 184, h: 120 } }
export const AREA = { w: 480, h: 280 }
export const FIRST_COLUMNS = ['id bigint PK']
/** Drawing a rectangle in a database design makes a table. It is filled, so that it can be grabbed anywhere. */
export const newTable = (doc: Doc) => doc.meta.template === 'erd' && { columns: FIRST_COLUMNS, fill: undefined }
export const boxy = (n: Node): Boxy => (!n.shape || n.shape === 'text' ? 'rect' : n.shape)
/** A shape that is empty and shows what is behind it. Text does not count as empty even without a border. */
export const hollow = (n: Node) => n.fill === 'none' && n.shape !== 'text'
export const within = (p: Point, b: Box, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad
export const holds = (outer: Box, b: Box) => within({ x: b.x, y: b.y }, outer) && within({ x: b.x + b.w, y: b.y + b.h }, outer)
export const touching = (a: Box, b: Box, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad
export const middle = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })
export const spin = (p: Point, c: Point, angle: number): Point => {
  const [x, y] = turn([p.x, p.y], [c.x, c.y], angle)
  return { x, y }
}
/** The group and the zone that something lands in, by its own middle. Boxes that move together can come from different ones. */
export function landing(g: Gesture & { kind: 'move' }, box: Box) {
  const at = middle(moved(box, g.by!))
  const under = (all: { id: string; bounds: Box }[]) => all.findLast((a) => within(at, a.bounds))?.id
  return { into: under(g.boxes), zone: g.zones.length || g.whole ? undefined : under(g.areas) }
}
export const around = (boxes: Box[]): Box => {
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))]
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }
}
export const moved = (b: Box, by: Point): Box => ({ ...b, x: Math.round(b.x + by.x), y: Math.round(b.y + by.y) })
/** How many of the groups are around it */
export const depthOf = (group: Group, groups: Group[]): number => {
  const parent = groups.find((g) => g.id === group.parent)
  return parent ? depthOf(parent, groups) + 1 : 0
}
const LOOK = Object.keys(lookSchema.shape) as (keyof Look)[]
export const lookOf = (item: Look): Look => Object.fromEntries(LOOK.filter((k) => item[k] !== undefined).map((k) => [k, item[k]]))

/** The name that tells a zone from other things on screen and in the selection */
export const zoneOf = (id: string | undefined) => (id?.startsWith('zone:') ? id.slice(5) : undefined)

export const presetOf = (shape: Boxy, center: Point): Box => {
  const { w, h } = PRESET[shape]
  return { x: Math.round(center.x - w / 2), y: Math.round(center.y - h / 2), w, h }
}
