import { autoSized, widthFor } from './fit.ts'
import { baseOf, boxOf, sizeOf, type Box } from './geometry.ts'
import { NODE_H, NODE_W, type Doc, type Group, type Node } from './model.ts'
import { flaws, tangle } from './router.ts'
import { merge, sectionOf, sectionsOf, slice, zoneKey, type SectionKey } from './sections.ts'
import { joinSequence, layoutSequence, sequenceBoxes } from './sequence.ts'
import { joinFigures, layoutSets, placeInSets } from './sets.ts'
import { templateOf } from './templates.ts'

export interface Cell {
  col: number
  row: number
}
type Point = { x: number; y: number }

const STEP_X = NODE_W + 96
const STEP_Y = NODE_H + 40
const LANE_STEP = NODE_H + 88
/** 그룹 테두리와 안쪽 내용 사이의 간격. head는 제목이 들어갈 위쪽 간격이다. */
export const GROUP = { pad: 24, head: 40 }
export const headOf = (group: Group) => GROUP.head + (group.note ? 20 : 0)
const MARGIN = 16
const DOWN_GAP = 64
const LANE_W = NODE_W + 72
/** 노트북에서 그림이 보이는 넓이. 배치 방향을 고르는 기준으로만 쓴다. */
const SCREEN = { w: 1080, h: 640 }

const collides = (p: Point, others: Node[], { w, h } = { w: NODE_W, h: NODE_H }) => others.some((n) => !apart({ x: p.x - MARGIN, y: p.y - MARGIN, w: w + MARGIN * 2, h: h + MARGIN * 2 }, boxOf(n)))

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

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

function neighbours(doc: Doc, id: string) {
  const before: string[] = []
  const after: string[] = []
  for (const e of Object.values(doc.edges)) {
    if (e.to === id && e.from !== id) before.push(e.from)
    if (e.from === id && e.to !== id) after.push(e.to)
  }
  return { before, after }
}

/** 선행 노드가 먼저 오도록 정렬한다. 순환이 있으면 처음 만난 순서를 따른다. */
function flowOrder(doc: Doc, ids: string[]): string[] {
  const wanted = new Set(ids)
  const seen = new Set<string>()
  const out: string[] = []
  const visit = (id: string) => {
    if (!wanted.has(id) || seen.has(id)) return
    seen.add(id)
    for (const prev of neighbours(doc, id).before) visit(prev)
    out.push(id)
  }
  ids.forEach(visit)
  return out
}

const withPositions = (doc: Doc, positions: Map<string, Point>): Doc => {
  const nodes = { ...doc.nodes }
  for (const [id, p] of positions) {
    const n = nodes[id]!
    if (n.x !== p.x || n.y !== p.y) nodes[id] = { ...n, ...p }
  }
  return { ...doc, nodes }
}

export interface Request {
  /** 자리를 정할 노드 */
  ids: string[]
  cells: Record<string, Cell>
  /** 글자가 바뀌어 폭을 다시 정할 노드 */
  rewritten: string[]
  /** 연결이나 내용이 바뀌어 다시 배치할 구역 */
  rewired: Set<SectionKey>
  /** 새 구역을 놓을 쪽 */
  sides: Record<string, 'right' | 'below'>
}

/** 구역마다 따로 배치한 뒤, 구역끼리 겹치지 않게 놓는다. before는 명령을 실행하기 전의 문서이다. */
export function arrange(doc: Doc, before: Doc, { ids, cells, rewritten, rewired, sides }: Request): Doc {
  const touched = new Set<SectionKey>(rewired)
  for (const id of [...ids, ...rewritten]) if (doc.nodes[id]) touched.add(sectionOf(doc, doc.nodes[id]))
  if (!touched.size) return doc
  for (const key of touched) {
    if (key && !doc.groups[key]) continue
    const mine = (id: string) => doc.nodes[id] && sectionOf(doc, doc.nodes[id]) === key
    doc = merge(doc, key, arrangePart(slice(doc, key), ids.filter(mine), cells, rewired.has(key), rewritten.filter(mine)))
  }
  return sectionsOf(doc).length ? settle(doc, before, touched, sides) : doc
}

const SECTION_GAP = 56
const around = (boxes: Box[]): Box => {
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))]
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }
}

/** 이번에 고친 구역은 원래 있던 자리에 두고, 자리를 빼앗긴 구역과 새 구역의 자리를 찾는다. 사람이 손댄 구역은 옮기지 않는다. */
function settle(doc: Doc, before: Doc, touched: Set<SectionKey>, sides: Request['sides']): Doc {
  const main = slice(doc, undefined)
  const mainBoxes = [...Object.values(main.nodes).map(boxOf), ...groupBoxes(main).values(), ...zoneBoxes(main).values(), ...sequenceBoxes(main)]
  const settled = mainBoxes.length ? [around(mainBoxes)] : []
  const [boxes, was] = [groupBoxes(doc), groupBoxes(before)]
  const keys = sectionsOf(doc)
    .map((g) => g.id)
    .filter((key) => boxes.has(key))
  const fixed = (key: string) => {
    const part = slice(doc, key)
    return Object.values(part.nodes).some((n) => n.pinned) || Object.values(part.zones).some((z) => z.x !== undefined)
  }
  const free = keys.filter((key) => !fixed(key))
  settled.push(...keys.filter((key) => !free.includes(key)).map((key) => boxes.get(key)!))
  const rank = (key: string) => (!was.has(key) ? 2 : touched.has(key) ? 0 : 1)
  const moved = new Map<string, Point>()
  for (const key of free.sort((a, b) => rank(a) - rank(b))) {
    const box = boxes.get(key)!
    const home = was.get(key)
    const stay = home && { ...box, x: home.x, y: home.y }
    const spot = stay && settled.every((b) => apart(stay, b)) ? stay : { ...box, ...placeSection(box, settled, sides[key]) }
    settled.push(spot)
    const [dx, dy] = [Math.round(spot.x - box.x), Math.round(spot.y - box.y)]
    if (dx || dy) for (const n of Object.values(doc.nodes)) if (sectionOf(doc, n) === key) moved.set(n.id, { x: n.x + dx, y: n.y + dy })
  }
  return withPositions(doc, moved)
}

/** 이미 있는 것의 오른쪽이나 아래에서, 전체가 화면에 가장 크게 보이는 빈자리를 고른다. */
function placeSection({ w, h }: Box, settled: Box[], side?: 'right' | 'below'): Point {
  if (!settled.length) return { x: 0, y: 0 }
  const all = around(settled)
  const spots = [all, ...settled].flatMap((b) => [...(side === 'below' ? [] : [{ x: b.x + b.w + SECTION_GAP, y: b.y }]), ...(side === 'right' ? [] : [{ x: b.x, y: b.y + b.h + SECTION_GAP }])])
  const zoom = (p: Point) => {
    const whole = around([all, { ...p, w, h }])
    return Math.min(SCREEN.w / whole.w, SCREEN.h / whole.h)
  }
  const pad = SECTION_GAP - 1
  return spots.filter((p) => settled.every((b) => apart({ x: p.x - pad, y: p.y - pad, w: w + pad * 2, h: h + pad * 2 }, b))).reduce((a, b) => (zoom(b) > zoom(a) + 1e-6 ? b : a))
}

/**
 * 구역 하나에서 ids의 자리를 정한다. 그 밖의 노드는 새 영역이 끼어들 때 필요한 만큼만 밀리고,
 * pinned 노드는 어떤 경우에도 움직이지 않는다.
 */
function arrangePart(doc: Doc, ids: string[], cells: Record<string, Cell>, rewired: boolean, rewritten: string[]): Doc {
  const targets = ids.filter((id) => doc.nodes[id] && !doc.nodes[id]!.pinned)
  const { flow } = templateOf(doc.meta.template)
  if (flow === 'sets' && (targets.length || rewired)) doc = joinFigures(doc)
  // 사람이 손댄 곳이 없으면 전체를 다시 배치해 가장 읽기 좋은 모양을 만든다. 손댄 뒤에는 새 노드의 자리만 찾는다.
  if (flow !== 'free' && Object.keys(doc.nodes).length && (targets.length || rewired) && Object.values(doc.nodes).every((n) => !n.pinned) && Object.values(doc.zones).every((z) => z.x === undefined)) {
    if (flow === 'sets') return layoutSets(doc)
    if (flow === 'sequence') return layoutSequence(doc)
    if (flow === 'columns') return spreadColumns(arrangeColumns(doc, targets))
    return bestDirection(sized(doc, flow === 'lanes'), flow === 'layers' ? layoutGroups : layoutLanes)
  }
  if (flow === 'sets') return placeInSets(doc, targets)
  // 자리를 찾을 때는 기본 폭으로 계산하고, 자리가 정해지면 그 자리에서 양옆으로 넓힌다.
  const bare = { ...doc, nodes: { ...doc.nodes } }
  for (const id of targets) bare.nodes[id] = withWidth(doc.nodes[id]!, baseOf(doc.nodes[id]!).w)
  if (flow === 'sequence') return [...new Set([...targets, ...rewritten])].reduce(widen, joinSequence(doc, targets))
  const placed = targets.length ? place(bare, targets, cells) : doc
  return [...new Set([...targets, ...rewritten])].reduce(widen, placed)
}

const withWidth = (n: Node, w: number): Node => {
  const base = baseOf(n).w
  if (!autoSized(n) || (n.w ?? base) === w) return n
  const { w: _, ...rest } = n
  return w === base ? rest : { ...rest, w }
}

/** 글자에 맞는 폭을 정한다. 열을 맞추는 구조에서는 모든 상자의 폭을 같게 한다. */
function sized(doc: Doc, even: boolean): Doc {
  const nodes = Object.values(doc.nodes)
  const widths = nodes.map((n) => (autoSized(n) ? widthFor(n) : sizeOf(n).w))
  const widest = Math.max(NODE_W, ...widths)
  return { ...doc, nodes: Object.fromEntries(nodes.map((n, i) => [n.id, withWidth(n, even ? widest : widths[i]!)])) }
}

/** 이웃과 붙거나 남의 그룹에 닿지 않을 때만 제자리에서 폭을 바꾼다. */
function widen(doc: Doc, id: string): Doc {
  const node = doc.nodes[id]
  if (!node || !autoSized(node)) return doc
  const { w } = sizeOf(node)
  const next = withWidth(node, widthFor(node))
  if (next === node) return doc
  const wide = { ...next, x: node.x - (sizeOf(next).w - w) / 2 }
  const { x, y, w: width, h } = boxOf(wide)
  const room = { x: x - MARGIN, y, w: width + MARGIN * 2, h }
  const changed = { ...doc, nodes: { ...doc.nodes, [id]: wide } }
  const clear =
    width <= w ||
    (Object.values(doc.nodes).every((n) => n.id === id || apart(room, boxOf(n))) &&
      [...groupBoxes(changed)].every(([group, box]) => (isInside(doc, node, group) ? Object.values(doc.nodes).every((n) => isInside(doc, n, group) || apart(boxOf(n), box)) : apart(room, box))))
  return clear ? changed : doc
}

function place(doc: Doc, targets: string[], cells: Record<string, Cell>): Doc {
  const { flow } = templateOf(doc.meta.template)
  if (flow === 'layers') return arrangeNear(doc, targets)
  if (flow === 'columns') return arrangeColumns(doc, targets)
  if (flow === 'lanes') return arrangeLanes(doc, targets)
  return arrangeFree(doc, targets, cells)
}

/** 영역의 기준 좌표를 구한다. 새 영역이면 이웃 영역 사이에 끼우고, 뒤쪽 영역만 밀어낸다. */
function zoneTrack(doc: Doc, zone: string, axis: 'x' | 'y', step: number, placed: Set<string>) {
  const zones = templateOf(doc.meta.template).zones.map((z) => z.id)
  const index = zones.indexOf(zone)
  const settled = Object.values(doc.nodes).filter((n) => placed.has(n.id) && !n.pinned && n.zone)
  const own = settled.find((n) => n.zone === zone)
  if (own) return { doc, at: own[axis] }

  const rank = (n: Node) => zones.indexOf(n.zone!)
  const earlier = settled.filter((n) => rank(n) < index)
  const later = settled.filter((n) => rank(n) > index)
  const nextAt = later.length ? Math.min(...later.map((n) => n[axis])) : undefined
  const at = earlier.length ? Math.max(...earlier.map((n) => n[axis])) + step : (nextAt ?? step) - step
  const push = nextAt === undefined ? 0 : Math.max(0, at + step - nextAt)
  if (push === 0) return { doc, at }
  const moved = new Map(later.map((n) => [n.id, { x: n.x, y: n.y, [axis]: n[axis] + push } as Point]))
  return { doc: withPositions(doc, moved), at }
}

function arrangeColumns(doc: Doc, targets: string[]): Doc {
  const placed = new Set(Object.keys(doc.nodes).filter((id) => !targets.includes(id)))
  const fresh = placed.size === 0
  for (const id of flowOrder(doc, targets)) {
    const track = zoneTrack(doc, doc.nodes[id]!.zone!, 'x', STEP_X, placed)
    doc = track.doc
    const { before, after } = neighbours(doc, id)
    const linked = [...before, ...after].filter((n) => placed.has(n)).map((n) => doc.nodes[n]!.y)
    const column = [...placed].map((n) => doc.nodes[n]!).filter((n) => n.x === track.at)
    const want = linked.length ? mean(linked) : column.length ? Math.max(...column.map((n) => n.y)) + STEP_Y : 0
    // 같은 열에서는 간격이 일정하도록 첫 노드 기준의 눈금에 맞춘다.
    const origin = column[0]?.y ?? want
    const y = origin + Math.round((want - origin) / STEP_Y) * STEP_Y
    const p = nearestFree(
      { x: track.at, y },
      'y',
      [...placed].map((n) => doc.nodes[n]!),
    )
    doc = withPositions(doc, new Map([[id, p]]))
    placed.add(id)
  }
  return fresh ? balanceColumns(doc) : doc
}

/** 열의 순서와 높이는 그대로 두고, 상자의 폭과 화살표 이름에 맞춰 열 사이를 벌린다. */
function spreadColumns(doc: Doc): Doc {
  const even = sized(doc, true)
  const xs = [...new Set(Object.values(even.nodes).map((n) => n.x))].sort((a, b) => a - b)
  const step = Math.max(NODE_W, ...Object.values(even.nodes).map((n) => sizeOf(n).w)) + STEP_X - NODE_W
  return roomiest((extra) => withPositions(even, new Map(Object.values(even.nodes).map((n) => [n.id, { x: xs[0]! + xs.indexOf(n.x) * (step + extra), y: n.y }]))))
}

/** 다 배치한 모양에서 가려진 이름이나 겹친 선이 있으면 간격을 조금씩 넓혀 보고, 가장 잘 보이는 것을 고른다. */
function roomiest(at: (extra: number) => Doc): Doc {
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

/** 처음 그릴 때만 실행한다. 열마다 연결된 순서대로 정렬하고 세로 가운데를 맞춘다. */
function balanceColumns(doc: Doc): Doc {
  const columns = Map.groupBy(Object.values(doc.nodes), (n) => n.x)
  const xs = [...columns.keys()].sort((a, b) => a - b)
  const y = new Map(Object.values(doc.nodes).map((n) => [n.id, n.y]))
  for (let sweep = 0; sweep < 6; sweep++) {
    for (const x of sweep % 2 ? xs.toReversed() : xs) {
      const scored = columns.get(x)!.map((n) => {
        const { before, after } = neighbours(doc, n.id)
        const linked = [...before, ...after].filter((id) => doc.nodes[id]!.x !== x).map((id) => y.get(id)!)
        return { id: n.id, score: linked.length ? mean(linked) : y.get(n.id)! }
      })
      scored.sort((a, b) => a.score - b.score).forEach(({ id }, i) => y.set(id, (i - (scored.length - 1) / 2) * STEP_Y))
    }
  }
  return withPositions(doc, new Map(Object.values(doc.nodes).map((n) => [n.id, { x: n.x, y: y.get(n.id)! }])))
}

function arrangeLanes(doc: Doc, targets: string[]): Doc {
  const zones = templateOf(doc.meta.template).zones.map((z) => z.id)
  const lane = (n: Node) => zones.indexOf(n.zone!)
  // along: 흐름이 나아가는 축, across: 레인이 나란히 놓이는 축
  const [along, across, step, laneStep] = doc.meta.down ? (['y', 'x', NODE_H + DOWN_GAP, LANE_W] as const) : (['x', 'y', STEP_X, LANE_STEP] as const)
  const placed = new Set(Object.keys(doc.nodes).filter((id) => !targets.includes(id)))
  for (const id of flowOrder(doc, targets)) {
    const node = doc.nodes[id]!
    const track = zoneTrack(doc, node.zone!, across, laneStep, placed)
    doc = track.doc
    const { before, after } = neighbours(doc, id)
    // 바로 옆 레인으로 넘어가는 흐름은 같은 순서에 두어 화살표가 곧게 가게 한다.
    const offset = (other: Node) => (Math.abs(lane(other) - lane(node)) === 1 ? 0 : step)
    const from = before.filter((n) => placed.has(n)).map((n) => doc.nodes[n]!)
    const to = after.filter((n) => placed.has(n)).map((n) => doc.nodes[n]!)
    const at = from.length ? Math.max(...from.map((n) => n[along] + offset(n))) : to.length ? Math.min(...to.map((n) => n[along] - offset(n))) : 0
    const want = doc.meta.down ? { x: track.at, y: at } : { x: at, y: track.at }
    const p = nearestFree(
      want,
      along,
      [...placed].map((n) => doc.nodes[n]!),
      true,
    )
    doc = withPositions(doc, new Map([[id, p]]))
    placed.add(id)
  }
  return doc
}

function arrangeFree(doc: Doc, targets: string[], cells: Record<string, Cell>): Doc {
  const placed = new Set(Object.keys(doc.nodes).filter((id) => !targets.includes(id)))
  for (const id of flowOrder(doc, targets)) {
    const others = [...placed].map((n) => doc.nodes[n]!)
    const cell = cells[id]
    const { before, after } = neighbours(doc, id)
    const prev = before.find((n) => placed.has(n))
    const next = after.find((n) => placed.has(n))
    const want = cell
      ? { x: cell.col * STEP_X, y: cell.row * STEP_Y }
      : prev
        ? { x: doc.nodes[prev]!.x + STEP_X, y: doc.nodes[prev]!.y }
        : next
          ? { x: doc.nodes[next]!.x - STEP_X, y: doc.nodes[next]!.y }
          : { x: 0, y: 0 }
    doc = withPositions(doc, new Map([[id, nearestFree(want, 'y', others)]]))
    placed.add(id)
  }
  return doc
}

type Link = [from: string, to: string]

/** 되돌아가는 연결을 뺀다. 순환이 생기면 먼저 적힌 연결이 흐름을 정하고, 나중 것을 응답으로 본다. */
function forward(all: Link[]): Link[] {
  const next = new Map<string, string[]>()
  const reaches = (from: string, to: string, seen = new Set<string>()): boolean => from === to || (next.get(from) ?? []).some((id) => !seen.has(id) && (seen.add(id), reaches(id, to, seen)))
  return all.filter(([from, to]) => {
    if (reaches(to, from)) return false
    next.set(from, [...(next.get(from) ?? []), to])
    return true
  })
}

/** 흐름에서 몇 번째 열에 놓일지 정한다. step은 연결 하나가 차지하는 열의 수다. */
function columnsOf(ids: string[], all: Link[], step: (link: Link) => number = () => 1): Map<string, number> {
  const links = forward(all)
  const rank = new Map<string, number>()
  const visit = (id: string): number => {
    if (!rank.has(id)) rank.set(id, Math.max(0, ...links.filter(([, to]) => to === id).map((l) => visit(l[0]) + step(l))))
    return rank.get(id)!
  }
  ids.forEach(visit)
  // 들어오는 선이 없는 노드는 맨 앞이 아니라 자신이 쓰이는 곳 바로 앞에 둔다.
  for (const id of ids) {
    const next = links.filter(([from]) => from === id)
    if (next.length && !links.some(([, to]) => to === id)) rank.set(id, Math.min(...next.map((l) => rank.get(l[1])! - step(l))))
  }
  return rank
}

interface Block {
  id: string
  w: number
  h: number
}

/** 크기가 다른 덩어리들을 열로 나누고, 연결된 것끼리 높이가 비슷해지도록 쌓는다. */
function stack(input: Block[], links: Link[], down: boolean, extra: number) {
  // 아래로 흐르는 배치는 가로와 세로를 바꿔 같은 계산을 한 뒤 되돌린다.
  const blocks = down ? input.map((b) => ({ id: b.id, w: b.h, h: b.w })) : input
  const between = down ? DOWN_GAP + extra / 2 : STEP_X - NODE_W + extra
  const rank = columnsOf(
    blocks.map((b) => b.id),
    links,
  )
  const columns = [...Map.groupBy(blocks, (b) => rank.get(b.id)!)].sort((a, b) => a[0] - b[0]).map(([, column]) => column)
  const gap = STEP_Y - NODE_H + (down ? extra : extra / 2)
  const mid = new Map<string, number>()
  for (const column of columns) {
    let y = -(column.reduce((sum, b) => sum + b.h + gap, -gap) / 2)
    for (const b of column) (mid.set(b.id, y + b.h / 2), (y += b.h + gap))
  }
  const column = new Map(columns.flatMap((c, i) => c.map((b) => [b.id, i] as const)))
  for (let sweep = 0; sweep < 8; sweep++) {
    for (const blocks of sweep % 2 ? columns.toReversed() : columns) {
      const want = new Map(
        blocks.map((b) => {
          const linked = links.flatMap(([from, to]) => (from === b.id ? [to] : to === b.id ? [from] : [])).filter((id) => column.get(id) !== column.get(b.id))
          return [b.id, linked.length ? mean(linked.map((id) => mid.get(id)!)) : mid.get(b.id)!]
        }),
      )
      blocks.sort((a, b) => want.get(a.id)! - want.get(b.id)!)
      let floor = -Infinity
      for (const b of blocks) {
        mid.set(b.id, Math.max(want.get(b.id)!, floor + b.h / 2))
        floor = mid.get(b.id)! + b.h / 2 + gap
      }
      const shift = mean(blocks.map((b) => want.get(b.id)! - mid.get(b.id)!))
      for (const b of blocks) mid.set(b.id, mid.get(b.id)! + shift)
    }
  }
  // 조금 어긋난 상자는 앞 상자와 줄을 맞춘다. 화살표가 짧게 꺾이지 않는다. 그러려고 옆 상자와는 조금 더 붙어도 된다.
  const tight = gap * 0.6
  columns.forEach((blocks, i) =>
    blocks.forEach((b, k) => {
      const [above, below] = [blocks[k - 1], blocks[k + 1]]
      const near = links
        .flatMap(([from, to]) => (from === b.id ? [to] : to === b.id ? [from] : []))
        .filter((id) => column.get(id)! < i)
        .map((id) => mid.get(id)!)
        .sort((p, q) => Math.abs(p - mid.get(b.id)!) - Math.abs(q - mid.get(b.id)!))[0]
      if (near === undefined || Math.abs(near - mid.get(b.id)!) > 32) return
      if (above && near - mid.get(above.id)! < (above.h + b.h) / 2 + tight) return
      if (below && mid.get(below.id)! - near < (below.h + b.h) / 2 + tight) return
      mid.set(b.id, near)
    }),
  )
  const at = new Map<string, Point>()
  let x = 0
  for (const blocks of columns) {
    const w = Math.max(...blocks.map((b) => b.w))
    for (const b of blocks) at.set(b.id, { x: x + (w - b.w) / 2, y: mid.get(b.id)! - b.h / 2 })
    x += w + between
  }
  const top = Math.min(...[...at.values()].map((p) => p.y))
  for (const p of at.values()) p.y = Math.round(p.y - top)
  const [w, h] = [x - between, Math.max(...blocks.map((b) => at.get(b.id)!.y + b.h))]
  if (!down) return { at, w, h }
  return { at: new Map([...at].map(([id, p]) => [id, { x: p.y, y: p.x }])), w: h, h: w }
}

const isInside = (doc: Doc, node: Node, group: string) => {
  for (let g = node.group; g; g = doc.groups[g]?.parent) if (g === group) return true
  return false
}

/** 그룹을 안쪽부터 배치해 하나의 덩어리로 만들고, 바깥에서는 그 덩어리를 노드처럼 다룬다. */
function layoutGroup(doc: Doc, down: boolean, extra: number, group?: string): Layout {
  const nodes = Object.values(doc.nodes)
  const inner = new Map(
    Object.values(doc.groups)
      .filter((g) => g.parent === group && nodes.some((n) => isInside(doc, n, g.id)))
      .map((g) => [g.id, layoutGroup(doc, down, extra, g.id)] as const),
  )
  const own = nodes.filter((n) => n.group === group)
  const blocks = [...own.map((n) => ({ id: n.id, ...sizeOf(n) })), ...[...inner].map(([id, b]) => ({ id, w: b.w + GROUP.pad * 2, h: b.h + GROUP.head + GROUP.pad }))]
  const blockOf = (id: string) => {
    const node = doc.nodes[id]!
    return node.group === group ? id : [...inner.keys()].find((g) => isInside(doc, node, g))
  }
  const links = Object.values(doc.edges).flatMap((e): Link[] => {
    const [from, to] = [blockOf(e.from), blockOf(e.to)]
    return from && to && from !== to ? [[from, to]] : []
  })
  if (!blocks.length) return { at: new Map(), w: 0, h: 0 }
  const { at, w, h } = stack(blocks, links, down, extra)
  const out = new Map<string, Point>()
  for (const [id, p] of at) {
    const block = inner.get(id)
    if (block) for (const [child, q] of block.at) out.set(child, { x: p.x + GROUP.pad + q.x, y: p.y + GROUP.head + q.y })
    else out.set(id, p)
  }
  // 그룹 안의 노드와 이어진 바깥 노드는, 그룹의 가운데가 아니라 그 노드와 나란히 놓는다. 여럿과 이어졌으면 조금만 옮기면 되는 쪽에 맞춘다.
  const [side, span] = down ? (['x', 'w'] as const) : (['y', 'h'] as const)
  for (const n of own) {
    const partners = [...new Set(neighbours(doc, n.id).before.concat(neighbours(doc, n.id).after))]
    if (!partners.length || partners.some((id) => !out.has(id) || doc.nodes[id]!.group === group)) continue
    const size = sizeOf(n)
    const now = out.get(n.id)!
    const spot = partners.map((id) => out.get(id)![side] + (sizeOf(doc.nodes[id]!)[span] - size[span]) / 2).reduce((a, b) => (Math.abs(b - now[side]) < Math.abs(a - now[side]) ? b : a))
    if (partners.length > 1 && Math.abs(spot - now[side]) > 64) continue
    const want = { ...now, [side]: spot }
    const clear = blocks.every((b) => b.id === n.id || apart({ ...want, ...size }, { ...at.get(b.id)!, w: b.w + MARGIN, h: b.h + MARGIN }))
    if (clear) out.set(n.id, want)
  }
  return { at: out, w, h }
}

interface Layout {
  at: Map<string, Point>
  w: number
  h: number
}

/** 방향을 정하면, 간격을 얼마나 더 벌릴지에 따라 자리를 계산하는 함수를 돌려준다. */
type Planner = (doc: Doc, down: boolean) => (extra: number) => Layout
const layoutGroups: Planner = (doc, down) => (extra) => layoutGroup(doc, down, extra)

/** 오른쪽으로 흐르는 배치와 아래로 흐르는 배치를 모두 구해, 화면에 더 크게 보이는 쪽을 쓴다. */
function bestDirection(doc: Doc, plan: Planner): Doc {
  const [right, below] = [plan(doc, false), plan(doc, true)]
  const zoom = (size: Layout) => Math.min(1, SCREEN.w / size.w, SCREEN.h / size.h)
  // 가로 읽기가 더 익숙하므로 차이가 있을 때만 아래로 흐르게 한다.
  const down = templateOf(doc.meta.template).down ?? zoom(below(0)) > zoom(right(0)) * 1.05
  const { down: was = false, ...meta } = doc.meta
  const turned = was === down ? doc : { ...doc, meta: down ? { ...meta, down } : meta }
  return roomiest((extra) => withPositions(turned, (down ? below : right)(extra).at))
}

/** 레인 안에서 순서가 같은 노드는 흐름과 직각으로 쌓는다. */
function layoutLanes(doc: Doc, down: boolean): (extra: number) => Layout {
  const zones = templateOf(doc.meta.template).zones.map((z) => z.id)
  const nodes = Object.values(doc.nodes)
  const lane = (id: string) => zones.indexOf(doc.nodes[id]!.zone!)
  const links = Object.values(doc.edges).map((e): Link => [e.from, e.to])
  // 옆 레인으로 하나만 이어지면 같은 순서에 두어 화살표가 곧게 가게 한다.
  const straight = ([from, to]: Link) => Math.abs(lane(from) - lane(to)) === 1 && links.filter((l) => l[0] === from && lane(l[1]) === lane(to)).length === 1
  const rank = columnsOf(
    nodes.map((n) => n.id),
    links,
    (l) => (straight(l) ? 0 : 1),
  )
  const first = Math.min(...rank.values())
  // 폭은 앞에서 모두 같게 맞췄다.
  const { w } = sizeOf(nodes[0]!)
  const steps = (extra: number) =>
    (down ? [NODE_H + DOWN_GAP + extra / 2, w + 32, w + LANE_W - NODE_W + extra] : [w + STEP_X - NODE_W + extra, STEP_Y, LANE_STEP + extra / 2]) as [number, number, number]
  const slot = new Map<string, number>()
  const peers = Map.groupBy(nodes, (n) => `${n.zone}:${rank.get(n.id)}`)
  for (const members of peers.values()) members.forEach((n, i) => slot.set(n.id, i))
  const depth = new Map(zones.map((zone) => [zone, Math.max(0, ...nodes.filter((n) => n.zone === zone).map((n) => slot.get(n.id)! + 1))]))

  const placeAll = (extra = 0) => {
    const [step, pile, laneStep] = steps(extra)
    const at = new Map<string, Point>()
    let across = 0
    for (const zone of zones) {
      if (!depth.get(zone)) continue
      for (const n of nodes) {
        if (n.zone !== zone) continue
        const [a, b] = [(rank.get(n.id)! - first) * step, across + slot.get(n.id)! * pile]
        at.set(n.id, down ? { x: b, y: a } : { x: a, y: b })
      }
      across += (depth.get(zone)! - 1) * pile + laneStep
    }
    return at
  }
  // 레인 안에서 자리를 바꿔 보며 선이 덜 얽히는 순서를 찾는다.
  // ponytail: 모든 자리를 시험하므로 큰 그림에서는 건너뛴다. 필요해지면 바뀐 선만 다시 계산한다.
  let best = nodes.length <= 24 ? tangle(withPositions(doc, placeAll())) : 0
  for (let pass = 0; best && pass < 2; pass++) {
    for (const n of nodes) {
      for (let to = 0; to < depth.get(n.zone!)!; to++) {
        const from = slot.get(n.id)!
        if (from === to) continue
        const other = peers.get(`${n.zone}:${rank.get(n.id)}`)!.find((m) => slot.get(m.id) === to)
        slot.set(n.id, to)
        if (other) slot.set(other.id, from)
        const next = tangle(withPositions(doc, placeAll()))
        if (next < best) best = next
        else {
          slot.set(n.id, from)
          if (other) slot.set(other.id, to)
        }
      }
    }
  }
  return (extra) => {
    const at = placeAll(extra)
    return { at, w: Math.max(...[...at.values()].map((p) => p.x)) + w, h: Math.max(...[...at.values()].map((p) => p.y)) + NODE_H }
  }
}

interface Rect extends Point {
  w: number
  h: number
}
const apart = (a: Rect, b: Rect) => a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h

/** 그룹의 테두리를 안에 든 노드에서 계산한다. 바깥 그룹이 먼저 나온다. */
export function groupBoxes(doc: Doc): Map<string, Rect> {
  const out = new Map<string, Rect>()
  const visit = (group?: string): Rect[] => {
    const own = Object.values(doc.nodes)
      .filter((n) => n.group === group)
      .map((n): Rect => boxOf(n))
    for (const g of Object.values(doc.groups)) {
      if (g.parent !== group) continue
      // 접은 그룹을 대신하는 카드는 그룹이 차지하던 자리를 그대로 쓴다.
      const card = doc.nodes[g.id]
      if (card) {
        out.set(g.id, boxOf(card))
        own.push(boxOf(card))
        continue
      }
      const slot = { x: 0, y: 0, w: 0, h: 0 }
      out.set(g.id, slot)
      const inside = visit(g.id)
      if (g.template) {
        const part = slice(doc, g.id)
        inside.push(...zoneBoxes(part).values(), ...sequenceBoxes(part))
      }
      if (!inside.length) {
        out.delete(g.id)
        continue
      }
      const [x, y] = [Math.min(...inside.map((r) => r.x)) - GROUP.pad, Math.min(...inside.map((r) => r.y)) - headOf(g)]
      Object.assign(slot, { x, y, w: Math.max(...inside.map((r) => r.x + r.w)) + GROUP.pad - x, h: Math.max(...inside.map((r) => r.y + r.h)) + GROUP.pad - y })
      own.push(slot)
    }
    return own
  }
  if (Object.keys(doc.groups).length) visit()
  return out
}

/**
 * 사람이 손댄 그림에 노드를 더한다. 연결된 노드 가까이에서, 어떤 그룹과도 어긋나지 않는 빈자리를 찾는다.
 * 붙어 있는 두 노드 사이에 끼우면 뒤 노드의 자리를 차지하고, 뒤 노드의 자리를 다시 찾는다. 그러지 않으면 화살표가 거꾸로 돌아간다.
 */
function arrangeNear(doc: Doc, targets: string[]): Doc {
  const placed = new Set(Object.keys(doc.nodes).filter((id) => !targets.includes(id)))
  const steps = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]
  const queue = flowOrder(doc, targets)
  /** 밀려난 노드 → 그 자리를 차지한 노드 */
  const pushed = new Map<string, string>()
  const [along, step] = doc.meta.down ? (['y', NODE_H] as const) : (['x', NODE_W] as const)
  for (let id = queue.shift(); id; id = queue.shift()) {
    const node = doc.nodes[id]!
    const { w, h } = sizeOf(node)
    const settled = { ...doc, nodes: Object.fromEntries([...placed].map((n) => [n, doc.nodes[n]!])) }
    const others = Object.values(settled.nodes)
    const { before, after } = neighbours(doc, id)
    const prev = pushed.get(id) ?? before.find((n) => placed.has(n))
    const near = prev ?? after.find((n) => placed.has(n)) ?? others.find((n) => n.group === node.group)?.id ?? others[0]?.id
    const anchor = near ? boxOf(doc.nodes[near]!) : { x: 0, y: 0, w: NODE_W, h: NODE_H }
    const ahead = !near ? 0 : near === prev || !after.includes(near) ? 1 : -1
    const origin = doc.meta.down
      ? { x: anchor.x + (anchor.w - w) / 2, y: ahead > 0 ? anchor.y + anchor.h + DOWN_GAP : anchor.y + ahead * (h + DOWN_GAP) }
      : { x: ahead > 0 ? anchor.x + anchor.w + STEP_X - NODE_W : anchor.x + ahead * STEP_X, y: anchor.y + (anchor.h - h) / 2 }
    const spots = steps.flatMap((i) => steps.map((j) => ({ x: origin.x + i * STEP_X, y: origin.y + j * STEP_Y, far: Math.abs(i) * 1.5 + Math.abs(j) }))).sort((a, b) => a.far - b.far)
    const fits = (p: Point, rest = settled.nodes) => {
      if (collides(p, Object.values(rest), { w, h })) return false
      const next = { ...settled, nodes: { ...rest, [node.id]: { ...node, ...p } } }
      const boxes = groupBoxes(next)
      const related = (a: string, b: string) => {
        for (let g: string | undefined = a; g; g = doc.groups[g]?.parent) if (g === b) return true
        return false
      }
      return [...boxes].every(
        ([group, box]) =>
          Object.values(next.nodes).every((n) => isInside(doc, n, group) || apart(boxOf(n), box)) && [...boxes].every(([g, b]) => related(g, group) || related(group, g) || apart(b, box)),
      )
    }
    const following =
      prev &&
      after
        .map((n) => doc.nodes[n]!)
        .find((n) => {
          const gap = n[along] - anchor[along] - (doc.meta.down ? anchor.h : anchor.w)
          return placed.has(n.id) && !n.pinned && !pushed.has(n.id) && gap >= 0 && gap < step + MARGIN * 2
        })
    if (following) {
      const { [following.id]: _, ...rest } = settled.nodes
      const was = boxOf(following)
      const spot = doc.meta.down ? { x: was.x + (was.w - w) / 2, y: was.y } : { x: was.x, y: was.y + (was.h - h) / 2 }
      if (fits(spot, rest)) {
        doc = withPositions(doc, new Map([[id, spot]]))
        placed.add(id)
        placed.delete(following.id)
        pushed.set(following.id, id)
        queue.unshift(following.id)
        continue
      }
    }
    // 밀려난 노드는 원래 있던 선과 얽히기 쉬우므로, 가까운 자리 몇 곳을 견줘 본다.
    const mess = (p: Point) => tangle(withPositions(doc, new Map([[node.id, p]])))
    const options = pushed.has(id)
      ? spots
          .filter((p) => fits(p))
          .slice(0, 4)
          .map((p) => ({ p, mess: mess(p) }))
      : []
    const { x, y } = options.sort((a, b) => a.mess - b.mess)[0]?.p ?? spots.find((p) => fits(p)) ?? nearestFree(origin, 'y', others)
    doc = withPositions(doc, new Map([[id, { x, y }]]))
    placed.add(id)
  }
  return doc
}

export type Side = 'left' | 'right' | 'above' | 'below'

export function besideOf(doc: Doc, id: string, anchor: string, side: Side): Point {
  const a = boxOf(doc.nodes[anchor]!)
  const others = Object.values(doc.nodes).filter((n) => n.id !== id)
  const horizontal = side === 'left' || side === 'right'
  const sign = side === 'left' || side === 'above' ? -1 : 1
  const want = horizontal ? { x: sign > 0 ? a.x + a.w + STEP_X - NODE_W : a.x - STEP_X, y: a.y } : { x: a.x, y: sign > 0 ? a.y + a.h + STEP_Y - NODE_H : a.y - STEP_Y }
  return nearestFree(want, horizontal ? 'y' : 'x', others)
}

const ZONE_PAD = 28
const ZONE_HEAD = 30
/** 영역의 테두리. 사람이 자리를 정한 영역은 그대로 두고, 나머지는 안에 든 노드에서 계산한다. */
export function zoneBoxes(doc: Doc): Map<string, Rect> {
  const sections = sectionsOf(doc)
  if (!sections.length) return zonesIn(doc)
  return new Map([undefined, ...sections.map((g) => g.id)].flatMap((key) => [...zonesIn(slice(doc, key))].map(([zone, box]) => [zoneKey(key, zone), box] as const)))
}

function zonesIn(doc: Doc): Map<string, Rect> {
  const out = new Map<string, Rect>()
  const template = templateOf(doc.meta.template)
  if (template.flow === 'free' || !template.zones.length) return out
  const columns = template.flow === 'columns' || doc.meta.down === true
  const zoned = Object.values(doc.nodes).filter((n) => n.zone)
  const reach = (n: Node) => {
    const b = boxOf(n)
    return (columns ? [b.x - ZONE_PAD, b.x + b.w + ZONE_PAD] : [b.y - ZONE_PAD, b.y + b.h + ZONE_PAD]) as [number, number]
  }
  // 사람이 다른 영역 쪽으로 옮긴 노드까지 감싸면 영역끼리 겹치므로 테두리 계산에서 뺀다.
  const strays = (n: Node) => {
    const [from, to] = reach(n)
    return zoned.some((o) => !o.pinned && o.zone !== n.zone && reach(o)[0] < to && reach(o)[1] > from)
  }
  const members = zoned.filter((n) => !n.pinned || !strays(n))
  const span = (nodes: Node[]) => {
    const b = nodes.map(boxOf)
    return {
      x0: Math.min(...b.map((n) => n.x)) - ZONE_PAD,
      x1: Math.max(...b.map((n) => n.x + n.w)) + ZONE_PAD,
      y0: Math.min(...b.map((n) => n.y)) - ZONE_PAD - ZONE_HEAD / 2,
      y1: Math.max(...b.map((n) => n.y + n.h)) + ZONE_PAD,
    }
  }
  const all = span(members)
  for (const { id } of template.zones) {
    const set = doc.zones[id]
    if (set?.hidden) continue
    if (set?.x !== undefined) {
      // 자리를 정한 뒤에 AI가 더한 노드는 감싸도록 넓힌다.
      const s = span(zoned.filter((n) => n.zone === id && !n.pinned))
      const [x, y] = [Math.min(set.x, s.x0), Math.min(set.y!, s.y0)]
      out.set(id, { x, y, w: Math.max(set.x + set.w!, s.x1) - x, h: Math.max(set.y! + set.h!, s.y1) - y })
      continue
    }
    const own = members.filter((n) => n.zone === id)
    if (!own.length) continue
    const s = span(own)
    const [x, y] = [columns ? s.x0 : all.x0, columns ? all.y0 : s.y0]
    out.set(id, { x, y, w: (columns ? s.x1 : all.x1) - x, h: (columns ? all.y1 : s.y1) - y })
  }
  return out
}
