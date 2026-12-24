import { boxOf, insideNode, sizeOf, titleOf, turn, type Box, type Pt } from './geometry.ts'
import { headOf, GROUP } from './layout.ts'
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
  const spots: Pt[] = [
    [0, 0],
    [d, 0],
    [d / 2, (d * Math.sqrt(3)) / 2],
  ]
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
  for (const [key, group] of Map.groupBy(items, (n) =>
    circles
      .filter((c) => n.in?.includes(c.id))
      .map((c) => c.id)
      .join(),
  )) {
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

/** 항목은 자신이 속한 원과 같은 그림에 들어간다. */
export const joinFigures = (doc: Doc): Doc =>
  put(
    doc,
    Object.values(doc.nodes).flatMap((n) => {
      const first = n.in?.map((id) => doc.nodes[id]).find(Boolean)
      if (!first || first.group === n.group) return []
      const { group: _, ...rest } = n
      return [first.group ? { ...rest, group: first.group } : rest]
    }),
  )

type Figure = { circles: Node[]; items: Node[]; group?: string }
/** 그룹 하나가 벤 다이어그램 하나이다. 그룹이 없는 원과 항목도 하나로 본다. */
const figuresOf = (nodes: Node[]): Figure[] =>
  [...Map.groupBy(nodes, (n) => n.group)].map(([group, all]) => ({ ...(group && { group }), circles: all.filter((n) => n.set), items: all.filter((n) => !n.set).map(narrowed) }))

/** 여러 그림을 나란히 놓을 때 한눈에 보이는 화면의 비율 */
const SCREEN = 1080 / 640
const BETWEEN = 40

/** 모든 그림의 원을 같은 크기로 맞추고 바둑판처럼 늘어놓는다. */
function layoutFigures(doc: Doc, figures: Figure[], origin: { x: number; y: number }): Node[] {
  let drawn: { nodes: Node[]; pad: number; head: number }[] = []
  for (let r = 150; ; r += 15) {
    const all = figures.map(({ circles, items, group }) => {
      const placed = circlesAt(circles, r)
      const filled = fill(placed, items, r >= 600)
      return filled && { nodes: [...placed, ...filled], pad: group ? GROUP.pad : 0, head: group ? headOf(doc.groups[group]!) : 0 }
    })
    if (all.every((f) => f !== undefined)) {
      drawn = all
      break
    }
  }
  const cells = drawn.map(({ nodes, pad, head }) => {
    const boxes = nodes.map(boxOf)
    const [x, y] = [Math.min(...boxes.map((b) => b.x)) - pad, Math.min(...boxes.map((b) => b.y)) - head]
    return { nodes, x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) + pad - x, h: Math.max(...boxes.map((b) => b.y + b.h)) + pad - y }
  })
  const [w, h] = [Math.max(...cells.map((c) => c.w)) + BETWEEN, Math.max(...cells.map((c) => c.h)) + BETWEEN]
  // 화면에 가장 크게 보이는 열의 수를 고른다.
  const size = (columns: number) => Math.max(columns * w, Math.ceil(cells.length / columns) * h * SCREEN)
  const columns = cells.map((_, i) => i + 1).reduce((a, b) => (size(b) < size(a) ? b : a))
  return cells.flatMap(({ nodes, x, y }, i) => {
    const [dx, dy] = [origin.x + (i % columns) * w - x, origin.y + Math.floor(i / columns) * h - y]
    return nodes.map((n) => ({ ...n, x: Math.round(n.x + dx), y: Math.round(n.y + dy) }))
  })
}

/** 속한 원에만 들고 나머지 원에는 들지 않는 부분의 윤곽. 원마다 그 부분에 닿은 호를 찾아 끝과 끝을 잇는다. */
export function areaOf(circles: Node[], ids: string[]): Pt[][] {
  const STEPS = 180
  const arcs: Pt[][] = []
  for (const c of circles) {
    const { w, h } = sizeOf(c)
    const center: Pt = [c.x + w / 2, c.y + h / 2]
    const at = (i: number): Pt => turn([center[0] + (w / 2) * Math.cos((i / STEPS) * Math.PI * 2), center[1] + (h / 2) * Math.sin((i / STEPS) * Math.PI * 2)], center, c.angle ?? 0)
    const on = (i: number) =>
      only(
        circles.filter((o) => o !== c),
        ids,
        at(i),
        0,
      )
    /** 닿는 곳과 닿지 않는 곳의 경계를 좁혀 간다. */
    const edge = (yes: number, no: number) => {
      for (let k = 0; k < 14; k++) on((yes + no) / 2) ? (yes = (yes + no) / 2) : (no = (yes + no) / 2)
      return at(yes)
    }
    const steps = Array.from({ length: STEPS }, (_, i) => i)
    const add = (arc: Pt[]) => arcs.push(ids.includes(c.id) ? arc : arc.reverse())
    if (steps.every(on)) add([...steps.map(at), at(0)])
    else
      for (const i of steps) {
        if (!on(i) || on(i - 1)) continue
        let end = i
        while (on(end + 1)) end++
        add([edge(i, i - 1), ...Array.from({ length: end - i + 1 }, (_, k) => at(i + k)), edge(end, end + 1)])
      }
  }
  const loops: Pt[][] = []
  const far = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1])
  for (let loop = arcs.shift(); loop; loop = arcs.shift()) {
    for (;;) {
      const end = loop.at(-1)!
      const next = arcs.reduce<Pt[] | undefined>((a, b) => (far(b[0]!, end) < far((a ?? loop!)[0]!, end) ? b : a), undefined)
      if (!next) break
      loop.push(...arcs.splice(arcs.indexOf(next), 1)[0]!)
    }
    loops.push(loop)
  }
  return loops
}

const put = (doc: Doc, nodes: Node[]): Doc => ({ ...doc, nodes: { ...doc.nodes, ...Object.fromEntries(nodes.map((n) => [n.id, n])) } })
const narrowed = ({ w: _, ...n }: Node): Node => (sizeOf(n).w > WIDEST ? { ...n, w: WIDEST } : n)

/** 벤 다이어그램 전체를 배치한다. 모든 글자가 제자리에 들어갈 때까지 원을 키운다. */
export const layoutSets = (doc: Doc): Doc => put(doc, layoutFigures(doc, figuresOf(Object.values(doc.nodes)), { x: 0, y: 0 }))

/** 사람이 손댄 벤 다이어그램에서는 새로 넣은 것의 자리만 찾는다. 통째로 새로 그린 그림은 오른쪽 빈 곳에 놓는다. */
export function placeInSets(doc: Doc, targets: string[]): Doc {
  const fresh = figuresOf(Object.values(doc.nodes)).filter((f) => f.circles.length && f.circles.every((c) => targets.includes(c.id)))
  const isFresh = (n: Node) => fresh.some((f) => f.group === n.group)
  const rest = Object.values(doc.nodes)
    .filter((n) => !isFresh(n))
    .map(boxOf)
  if (fresh.length) {
    // 그룹의 테두리와 제목이 차지하는 만큼 더 띄운다.
    const origin = rest.length ? { x: Math.max(...rest.map((b) => b.x + b.w)) + GROUP.pad + BETWEEN, y: Math.min(...rest.map((b) => b.y)) - GROUP.head } : { x: 0, y: 0 }
    doc = put(doc, layoutFigures(doc, fresh, origin))
    targets = targets.filter((id) => !isFresh(doc.nodes[id]!))
  }
  for (const id of targets.toSorted((a, b) => Number(!doc.nodes[a]!.set) - Number(!doc.nodes[b]!.set))) {
    const node = doc.nodes[id]!
    const mine = Object.values(doc.nodes).filter((n) => n.group === node.group)
    const others = mine.filter((n) => !targets.includes(n.id) || (n !== node && n.w !== undefined))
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
    const all = mine.filter((n) => n.set)
    const ids = all.filter((c) => item.in?.includes(c.id)).map((c) => c.id)
    if (!ids.length) continue
    const avoid = [
      ...all.map(titleOf),
      ...Object.values(doc.nodes)
        .filter((n) => !n.set && n.id !== id && !(targets.includes(n.id) && targets.indexOf(n.id) > targets.indexOf(id)))
        .map(boxOf),
    ]
    const { x, y } = spotIn(all, ids, sizeOf(item), avoid) ?? centered(mean(all.filter((c) => ids.includes(c.id)).map((c) => middle(boxOf(c)))), sizeOf(item))
    doc = put(doc, [{ ...item, x: Math.round(x), y: Math.round(y) }])
  }
  return doc
}
