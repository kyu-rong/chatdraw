import { apart } from '../geometry/boxes.ts'
import { autoSized, widthFor } from '../geometry/fit.ts'
import { baseOf, boxOf, sizeOf } from '../geometry/geometry.ts'
import { NODE_H, NODE_W, type Doc, type Node } from '../model/model.ts'
import { flaws } from '../routing/router.ts'

/** Spacing and free spot search shared by the layout methods */

export type Point = { x: number; y: number }

export interface Layout {
  at: Map<string, Point>
  w: number
  h: number
}

export const STEP_X = NODE_W + 96

export const STEP_Y = NODE_H + 40

export const LANE_STEP = NODE_H + 88

export const MARGIN = 16

export const DOWN_GAP = 64

export const LANE_W = NODE_W + 72

/** The area in which a diagram is visible on a laptop. Used only to choose the direction of the layout. */
export const SCREEN = { w: 1080, h: 640 }

export const collides = (p: Point, others: Node[], { w, h } = { w: NODE_W, h: NODE_H }) =>
  others.some((n) => !apart({ x: p.x - MARGIN, y: p.y - MARGIN, w: w + MARGIN * 2, h: h + MARGIN * 2 }, boxOf(n)))

/** Looks for a free spot, nearest first. The canvas is infinite, so it always ends. */
export function nearestFree(want: Point, axis: 'x' | 'y', others: Node[], forwardOnly = false): Point {
  const step = axis === 'x' ? STEP_X : STEP_Y
  for (let i = 0; ; i++) {
    for (const sign of i === 0 || forwardOnly ? [1] : [1, -1]) {
      const p = { ...want, [axis]: want[axis] + sign * i * step }
      if (!collides(p, others)) return p
    }
  }
}

/** When a table grows, pushes what is below and to the right by that much. It never makes a gap larger than it was. */
export function makeRoom(doc: Doc, was: Node): Doc {
  const old = boxOf(was)
  const at = new Map<string, Point>()
  const placed = (n: Node) => ({ ...boxOf(n), ...at.get(n.id) })
  for (const [axis, size, other, breadth] of [
    ['y', 'h', 'x', 'w'],
    ['x', 'w', 'y', 'h'],
  ] as const) {
    const grown = [{ from: old, to: boxOf(doc.nodes[was.id]!) }]
    const rest = Object.values(doc.nodes)
      .filter((n) => n.id !== was.id && !n.set)
      .sort((a, b) => a[axis] - b[axis])
    for (const n of rest) {
      const box = placed(n)
      let to = box[axis]
      for (const g of grown) {
        const gap = box[axis] - (g.from[axis] + g.from[size])
        if (gap < 0 || box[other] >= g.to[other] + g.to[breadth] || box[other] + box[breadth] <= g.to[other]) continue
        to = Math.max(to, g.to[axis] + g.to[size] + Math.min(gap, 40))
      }
      if (to === box[axis]) continue
      at.set(n.id, { x: box.x, y: box.y, [axis]: to })
      grown.push({ from: box, to: placed(n) })
    }
  }
  return withPositions(doc, at)
}

export const withPositions = (doc: Doc, positions: Map<string, Point>): Doc => {
  const nodes = { ...doc.nodes }
  for (const [id, p] of positions) {
    const n = nodes[id]!
    if (n.x !== p.x || n.y !== p.y) nodes[id] = { ...n, ...p }
  }
  return { ...doc, nodes }
}

export const withWidth = (n: Node, w: number): Node => {
  const base = baseOf(n).w
  if (!autoSized(n) || (n.w ?? base) === w) return n
  const { w: _, ...rest } = n
  return w === base ? rest : { ...rest, w }
}

/** If labels are hidden or lines overlap in the finished layout, tries wider spacing step by step and picks the clearest. */
export function roomiest(at: (extra: number) => Doc): Doc {
  let best = at(0)
  let least = flaws(best)
  for (const extra of [24, 48, 72]) {
    if (!least) break
    const next = at(extra)
    const count = flaws(next)
    if (count < least) [best, least] = [next, count]
  }
  return best
}

/** Decides widths that fit the text. Structures with aligned columns give every box the same width. */
export function sized(doc: Doc, even: boolean): Doc {
  const nodes = Object.values(doc.nodes)
  const widths = nodes.map((n) => (autoSized(n) ? widthFor(n) : sizeOf(n).w))
  const widest = Math.max(NODE_W, ...widths)
  return { ...doc, nodes: Object.fromEntries(nodes.map((n, i) => [n.id, withWidth(n, even ? widest : widths[i]!)])) }
}
