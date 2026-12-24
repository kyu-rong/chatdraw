import { boxOf, insideNode, sizeOf, titleOf, type Box, type Pt } from './geometry.ts'
import type { Doc, Node } from './model.ts'

/** 글자와 원의 테두리 사이의 간격 */
const PAD = 8
/** 항목 하나의 최대 폭. 넘으면 줄을 바꾼다. */
const WIDEST = 160
/** 이웃한 두 원의 중심 사이의 거리(반지름의 배수). 겹치는 곳과 겹치지 않는 곳의 폭이 비슷해진다. */
const SPREAD = 1.1

const apart = (a: Box, b: Box) => a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h
const middle = ({ x, y, w, h }: Box): Pt => [x + w / 2, y + h / 2]
const mean = (points: Pt[]): Pt => [points.reduce((sum, p) => sum + p[0], 0) / points.length, points.reduce((sum, p) => sum + p[1], 0) / points.length]
const centered = ([x, y]: Pt, { w, h }: { w: number; h: number }): Box => ({ x: x - w / 2, y: y - h / 2, w, h })

/** 고른 원에만 들고 나머지 원에는 닿지 않는지 */
const only = (circles: Node[], ids: string[], p: Pt, pad: number) => circles.every((c) => insideNode(c, p, ids.includes(c.id) ? -pad : pad) === ids.includes(c.id))
/** 네모의 테두리를 따라 고르게 찍은 점으로 확인한다. */
const fits = (circles: Node[], ids: string[], { x, y, w, h }: Box, avoid: Box[]) =>
  [0, 0.25, 0.5, 0.75, 1].every((i) => [0, 0.5, 1].every((j) => only(circles, ids, [x + w * i, y + h * j], PAD))) && avoid.every((b) => apart({ x, y, w, h }, b))

/** 원 ids가 겹치는 곳에서, 그 한가운데와 가장 가까우면서 네모가 들어가는 자리 */
function spotIn(circles: Node[], ids: string[], size: { w: number; h: number }, avoid: Box[]): Box | undefined {
  const boxes = circles.filter((c) => ids.includes(c.id)).map(boxOf)
  const [x0, y0] = [Math.max(...boxes.map((b) => b.x)), Math.max(...boxes.map((b) => b.y))]
  const [w, h] = [Math.min(...boxes.map((b) => b.x + b.w)) - x0, Math.min(...boxes.map((b) => b.y + b.h)) - y0]
  const steps = Array.from({ length: 24 }, (_, i) => (i + 0.5) / 24)
  const open = steps.flatMap((i) => steps.map((j): Pt => [x0 + w * i, y0 + h * j])).filter((p) => only(circles, ids, p, 0) && avoid.every((b) => apart(centered(p, { w: 1, h: 1 }), b)))
  if (!open.length) return undefined
  const c = mean(open)
  const far = (p: Pt) => Math.hypot(p[0] - c[0], p[1] - c[1])
  return [c, ...open.sort((p, q) => far(p) - far(q))].map((p) => centered(p, size)).find((box) => fits(circles, ids, box, avoid))
}

/** 원이 하나면 그대로, 둘이면 나란히, 셋이면 세모꼴로 놓는다. */
function circlesAt(circles: Node[], r: number): Node[] {
  const d = r * SPREAD
  const spots: Pt[] = [[0, 0], [d, 0], [d / 2, (d * Math.sqrt(3)) / 2]]
  return circles.map((c, i) => {
    const [x, y] = spots[i % 3]!
    return { ...c, x: Math.round(x), y: Math.round(y), w: r * 2, h: r * 2, set: i % 3 === 2 ? 'bottom' : 'top' }
  })
}

/** 항목을 원이 겹치는 곳마다 모아 세로로 쌓는다. 자리가 모자라면 undefined이고, force면 넘치더라도 놓는다. */
function fill(circles: Node[], items: Node[], force: boolean): Node[] | undefined {
  const titles = circles.map(titleOf)
  if (!force && !circles.every((c, i) => fits(circles, [c.id], titles[i]!, []))) return undefined
  const out: Node[] = []
  for (const [key, group] of Map.groupBy(items, (n) => circles.filter((c) => n.in?.includes(c.id)).map((c) => c.id).join())) {
    const sizes = group.map(sizeOf)
    const size = { w: Math.max(...sizes.map((s) => s.w)), h: sizes.reduce((sum, s) => sum + s.h, 0) }
    const ids = key.split(',')
    // 속한 원이 지워진 항목은 그림 오른쪽에 모아 둔다.
    const box = key ? spotIn(circles, ids, size, titles) : { ...size, x: Math.max(0, ...circles.map((c) => c.x + c.w! + 40)), y: 0 }
    if (!box && !force) return undefined
    const { x, y, w } = box ?? centered(mean(circles.filter((c) => ids.includes(c.id)).map((c) => middle(boxOf(c)))), size)
    let top = y
    group.forEach((n, i) => {
      out.push({ ...n, x: Math.round(x + (w - sizes[i]!.w) / 2), y: Math.round(top) })
      top += sizes[i]!.h
    })
  }
  return out
}

const put = (doc: Doc, nodes: Node[]): Doc => ({ ...doc, nodes: { ...doc.nodes, ...Object.fromEntries(nodes.map((n) => [n.id, n])) } })
const narrowed = ({ w: _, ...n }: Node): Node => (sizeOf(n).w > WIDEST ? { ...n, w: WIDEST } : n)

/** 벤 다이어그램 전체를 배치한다. 모든 글자가 제자리에 들어갈 때까지 원을 키운다. */
export function layoutSets(doc: Doc): Doc {
  const nodes = Object.values(doc.nodes)
  const [circles, items] = [nodes.filter((n) => n.set), nodes.filter((n) => !n.set).map(narrowed)]
  for (let r = 150; ; r += 15) {
    const placed = circlesAt(circles, r)
    const filled = fill(placed, items, r >= 600)
    if (filled) return put(doc, [...placed, ...filled])
  }
}

/** 사람이 손댄 벤 다이어그램에서는 새로 넣은 것의 자리만 찾는다. */
export function placeInSets(doc: Doc, targets: string[]): Doc {
  for (const id of targets.toSorted((a, b) => Number(!doc.nodes[a]!.set) - Number(!doc.nodes[b]!.set))) {
    const node = doc.nodes[id]!
    const others = Object.values(doc.nodes).filter((n) => !targets.includes(n.id) || (n !== node && n.w !== undefined))
    const circles = others.filter((n) => n.set)
    if (node.set) {
      const [a, b] = circles
      const w = a ? sizeOf(a).w : 300
      const d = (w / 2) * SPREAD
      const at = !a ? { x: 0, y: 0 } : !b ? { x: a.x + d, y: a.y } : { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y) + d * 0.87 }
      doc = put(doc, [{ ...node, x: Math.round(at.x), y: Math.round(at.y), w, h: w, set: b ? 'bottom' : 'top' }])
      continue
    }
    const item = narrowed(node)
    const all = Object.values(doc.nodes).filter((n) => n.set)
    const ids = all.filter((c) => item.in?.includes(c.id)).map((c) => c.id)
    if (!ids.length) continue
    const avoid = [...all.map(titleOf), ...Object.values(doc.nodes).filter((n) => !n.set && n.id !== id && !(targets.includes(n.id) && targets.indexOf(n.id) > targets.indexOf(id))).map(boxOf)]
    const { x, y } = spotIn(all, ids, sizeOf(item), avoid) ?? centered(mean(all.filter((c) => ids.includes(c.id)).map((c) => middle(boxOf(c)))), sizeOf(item))
    doc = put(doc, [{ ...item, x: Math.round(x), y: Math.round(y) }])
  }
  return doc
}
