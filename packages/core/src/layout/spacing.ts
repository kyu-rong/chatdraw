import { apart } from '../geometry/boxes.ts'
import { autoSized, widthFor } from '../geometry/fit.ts'
import { baseOf, boxOf, sizeOf } from '../geometry/geometry.ts'
import { NODE_H, NODE_W, type Doc, type Node } from '../model/model.ts'
import { flaws } from '../routing/router.ts'

/** 배치 방식들이 함께 쓰는 간격과 빈자리 찾기 */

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

/** 노트북에서 그림이 보이는 넓이. 배치 방향을 고르는 기준으로만 쓴다. */
export const SCREEN = { w: 1080, h: 640 }

export const collides = (p: Point, others: Node[], { w, h } = { w: NODE_W, h: NODE_H }) =>
  others.some((n) => !apart({ x: p.x - MARGIN, y: p.y - MARGIN, w: w + MARGIN * 2, h: h + MARGIN * 2 }, boxOf(n)))

/** 원하는 자리에서 가까운 순서로 빈자리를 찾는다. 캔버스가 무한하므로 반드시 끝난다. */
export function nearestFree(want: Point, axis: 'x' | 'y', others: Node[], forwardOnly = false): Point {
  const step = axis === 'x' ? STEP_X : STEP_Y
  for (let i = 0; ; i++) {
    for (const sign of i === 0 || forwardOnly ? [1] : [1, -1]) {
      const p = { ...want, [axis]: want[axis] + sign * i * step }
      if (!collides(p, others)) return p
    }
  }
}

/** 테이블이 커지면 아래와 오른쪽에 있던 것을 그만큼 민다. 원래 간격보다 더 벌리지는 않는다. */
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

/** 다 배치한 모양에서 가려진 이름이나 겹친 선이 있으면 간격을 조금씩 넓혀 보고, 가장 잘 보이는 것을 고른다. */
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

/** 글자에 맞는 폭을 정한다. 열을 맞추는 구조에서는 모든 상자의 폭을 같게 한다. */
export function sized(doc: Doc, even: boolean): Doc {
  const nodes = Object.values(doc.nodes)
  const widths = nodes.map((n) => (autoSized(n) ? widthFor(n) : sizeOf(n).w))
  const widest = Math.max(NODE_W, ...widths)
  return { ...doc, nodes: Object.fromEntries(nodes.map((n, i) => [n.id, withWidth(n, even ? widest : widths[i]!)])) }
}
