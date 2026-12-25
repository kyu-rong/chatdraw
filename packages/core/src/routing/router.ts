import { groupBoxes, zoneBoxes } from '../geometry/boxes.ts'
import { boxOf, portOf, type Box, type PortSide, type Pt } from '../geometry/geometry.ts'
import { Grid } from '../geometry/grid.ts'
import { drawnMessages } from '../geometry/messages.ts'
import type { Doc, Edge, Node } from '../model/model.ts'
import { themes } from '../model/themes.ts'
import { bentPath, crossesOwn } from './bends.ts'
import { labelsOf } from './labels.ts'

const GAP = 24
const PORT_STEP = 18
/** 선을 테두리나 다른 선에서 떼는 간격. 도형과 그룹 테두리 사이의 가운데이다. */
const CLEAR = 12
/** 다른 도형을 지나는 선의 벌점 */
const BLOCKED = 5000

const center = (n: Node): Pt => {
  const b = boxOf(n)
  return [b.x + b.w / 2, b.y + b.h / 2]
}
/** 한 변에서 선이 나갈 수 있는 폭. 둥글거나 뾰족한 도형은 가운데 쪽만 쓴다. */
const portRoom = (n: Node) => {
  const { w, h } = boxOf(n)
  const side = Math.min(w, h)
  return Math.max(0, n.shape === 'ellipse' || n.shape === 'diamond' ? side * 0.5 : side - 24)
}

/** 이미 정한 변과 포트 위치 */
interface Fixed {
  from: PortSide
  to: PortSide
  offsetA: number
  offsetB: number
}

interface Route {
  from: PortSide
  to: PortSide
  points: Pt[]
}

/** 일직선 위의 중간점과 중복점을 없앤다. */
const simplify = (points: Pt[]): Pt[] => {
  const out: Pt[] = []
  for (const p of points) {
    const a = out.at(-1)
    const b = out.at(-2)
    if (a && a[0] === p[0] && a[1] === p[1]) continue
    if (a && b && ((a[0] === b[0] && a[0] === p[0]) || (a[1] === b[1] && a[1] === p[1]))) out.pop()
    out.push(p)
  }
  return out
}

interface Around {
  top: number
  bottom: number
  left: number
  right: number
  /** 사이에 있는 도형들의 바로 옆. 막힌 길은 여기로 비켜 간다. */
  xs: number[]
  ys: number[]
}

/** 변이 이미 정해졌으면 그 변을 쓰는 후보만 모은다. */
function collect(a: Node, b: Node, fixed?: Fixed) {
  const out: Route[] = []
  const add = (from: PortSide, to: PortSide, build: (s: Pt, e: Pt) => Pt[]) => {
    if (fixed && (from !== fixed.from || to !== fixed.to)) return
    const s = portOf(a, from, fixed?.offsetA ?? 0)
    const e = portOf(b, to, fixed?.offsetB ?? 0)
    out.push({ from, to, points: simplify([s, ...build(s, e), e]) })
  }
  return { out, add }
}

/** b가 a의 각 방향으로 얼마나 떨어져 있는지 */
const gaps = (a: Node, b: Node) => {
  const [p, q] = [boxOf(a), boxOf(b)]
  return { right: q.x - (p.x + p.w), left: p.x - (q.x + q.w), down: q.y - (p.y + p.h), up: p.y - (q.y + q.h) }
}

/** 어느 길로 가도 다른 도형을 지날 때만 쓰는 길. 앞뒤의 빈 곳으로 먼저 나간 뒤 바깥으로 돌아간다. */
function detours(a: Node, b: Node, around: Around, fixed?: Fixed): Route[] {
  const { out, add } = collect(a, b, fixed)
  const { right, left, down, up } = gaps(a, b)
  if (Math.max(down, up) >= GAP) {
    const [ahead, sign]: [PortSide, number] = down >= GAP ? ['b', 1] : ['t', -1]
    for (const x of around.xs)
      add(ahead, ahead === 'b' ? 't' : 'b', (s, e) => [
        [s[0], s[1] + sign * GAP],
        [x, s[1] + sign * GAP],
        [x, e[1] - sign * GAP],
        [e[0], e[1] - sign * GAP],
      ])
    for (const [side, x] of [
      ['l', around.left],
      ['r', around.right],
    ] as const) {
      add(ahead, side, (s, e) => [
        [s[0], s[1] + sign * GAP],
        [x, s[1] + sign * GAP],
        [x, e[1]],
      ])
      add(side, ahead === 'b' ? 't' : 'b', (s, e) => [
        [x, s[1]],
        [x, e[1] - sign * GAP],
        [e[0], e[1] - sign * GAP],
      ])
    }
  }
  if (Math.max(right, left) >= GAP) {
    const [ahead, sign]: [PortSide, number] = right >= GAP ? ['r', 1] : ['l', -1]
    for (const y of around.ys)
      add(ahead, ahead === 'r' ? 'l' : 'r', (s, e) => [
        [s[0] + sign * GAP, s[1]],
        [s[0] + sign * GAP, y],
        [e[0] - sign * GAP, y],
        [e[0] - sign * GAP, e[1]],
      ])
    for (const [side, y] of [
      ['t', around.top],
      ['b', around.bottom],
    ] as const) {
      add(ahead, side, (s, e) => [
        [s[0] + sign * GAP, s[1]],
        [s[0] + sign * GAP, y],
        [e[0], y],
      ])
      add(side, ahead === 'r' ? 'l' : 'r', (s, e) => [
        [s[0], y],
        [e[0] - sign * GAP, y],
        [e[0] - sign * GAP, e[1]],
      ])
    }
  }
  return out
}

function candidates(a: Node, b: Node, around: Around, fixed?: Fixed): Route[] {
  const { out, add } = collect(a, b, fixed)
  // 사이가 넓으면 꺾이는 자리를 더 촘촘히 나눠, 여러 선이 한 줄로 겹치지 않게 한다.
  const turns = (gap: number) => [0.5, 0.35, 0.65, 0.2, 0.8, ...(gap > 100 ? [0.425, 0.575, 0.275, 0.725] : [])]
  const { right, left, down, up } = gaps(a, b)
  if (Math.max(right, left) >= GAP) {
    const [from, to]: PortSide[] = right >= GAP ? ['r', 'l'] : ['l', 'r']
    for (const f of turns(Math.max(right, left)))
      add(from!, to!, (s, e) => [
        [s[0] + (e[0] - s[0]) * f, s[1]],
        [s[0] + (e[0] - s[0]) * f, e[1]],
      ])
  }
  if (Math.max(down, up) >= GAP) {
    const [from, to]: PortSide[] = down >= GAP ? ['b', 't'] : ['t', 'b']
    for (const f of turns(Math.max(down, up)))
      add(from!, to!, (s, e) => [
        [s[0], s[1] + (e[1] - s[1]) * f],
        [e[0], s[1] + (e[1] - s[1]) * f],
      ])
  }
  if (Math.max(right, left) >= GAP && Math.max(down, up) >= GAP) {
    const h: PortSide = right >= GAP ? 'r' : 'l'
    const v: PortSide = down >= GAP ? 'b' : 't'
    add(h, v === 'b' ? 't' : 'b', (s, e) => [[e[0], s[1]]])
    add(v, h === 'r' ? 'l' : 'r', (s, e) => [[s[0], e[1]]])
  }
  // 여러 선이 같은 쪽으로 돌아갈 때 겹치지 않도록 높이를 몇 가지 준비한다.
  for (const extra of [0, 14, 28]) {
    add('t', 't', (s, e) => [
      [s[0], around.top - extra],
      [e[0], around.top - extra],
    ])
    add('b', 'b', (s, e) => [
      [s[0], around.bottom + extra],
      [e[0], around.bottom + extra],
    ])
    add('l', 'l', (s, e) => [
      [around.left - extra, s[1]],
      [around.left - extra, e[1]],
    ])
    add('r', 'r', (s, e) => [
      [around.right + extra, s[1]],
      [around.right + extra, e[1]],
    ])
  }
  return out
}

const segmentHitsNode = (p: Pt, q: Pt, n: Box, pad = 6) =>
  Math.min(p[0], q[0]) < n.x + n.w + pad && Math.max(p[0], q[0]) > n.x - pad && Math.min(p[1], q[1]) < n.y + n.h + pad && Math.max(p[1], q[1]) > n.y - pad

/** 평행한 두 선분이 near 안에서 겹쳐 하나의 선처럼 보이는지 확인한다. */
const overlaps = (p: Pt, q: Pt, r: Pt, s: Pt, near = 6) => {
  for (const axis of [0, 1] as const) {
    const other = axis === 0 ? 1 : 0
    if (p[axis] !== q[axis] || r[axis] !== s[axis] || Math.abs(p[axis] - r[axis]) > near) continue
    const start = Math.max(Math.min(p[other], q[other]), Math.min(r[other], s[other]))
    const end = Math.min(Math.max(p[other], q[other]), Math.max(r[other], s[other]))
    if (end - start > 4) return true
  }
  return false
}

const crosses = (p: Pt, q: Pt, r: Pt, s: Pt) => {
  const between = (v: number, a: number, b: number) => v > Math.min(a, b) && v < Math.max(a, b)
  if (p[1] === q[1] && r[0] === s[0]) return between(r[0], p[0], q[0]) && between(p[1], r[1], s[1])
  if (p[0] === q[0] && r[1] === s[1]) return between(p[0], r[0], s[0]) && between(r[1], p[1], q[1])
  return false
}

const segments = (points: Pt[]) => points.slice(1).map((p, i) => [points[i]!, p] as const)

/** 경로를 정할 때 거듭 찾아보는 것. 선은 그릴 때마다 더한다. */
class Surroundings {
  nodes = new Grid<Node>()
  lines = new Grid<readonly [Pt, Pt]>()
  /** 그룹과 영역의 테두리. 선이 그 위로 지나가면 테두리에 묻혀 보이지 않는다. */
  borders = new Grid<readonly [Pt, Pt]>()
  private byX: Box[]
  private widest: number

  constructor(doc: Doc) {
    const nodes = Object.values(doc.nodes)
    for (const { x, y, w, h } of [...groupBoxes(doc).values(), ...zoneBoxes(doc).values()]) {
      const corners: Pt[] = [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
        [x, y],
      ]
      for (const line of segments(corners)) this.add(this.borders, line)
    }
    this.byX = nodes.map(boxOf).sort((a, b) => a.x - b.x)
    this.widest = Math.max(0, ...this.byX.map((b) => b.w))
    for (const n of nodes) {
      const { x, y, w, h } = boxOf(n)
      this.nodes.add(x, y, x + w, y + h, n)
    }
  }

  draw(points: Pt[]) {
    for (const line of segments(points)) this.add(this.lines, line)
  }

  private add(grid: Grid<readonly [Pt, Pt]>, line: readonly [Pt, Pt]) {
    const [p, q] = line
    grid.add(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), line)
  }

  /** 테두리나 다른 선에 붙어 가는 구간을 그 양옆으로 옮긴 길들. 도형에 닿는 양 끝 구간은 옮기지 않는다. */
  apart(points: Pt[], ends: Box[]): Pt[][] {
    const out: Pt[][] = []
    const last = points.length - 1
    for (let i = 2; i < last; i++) {
      const [p, q] = [points[i - 1]!, points[i]!]
      const axis = p[0] === q[0] ? 0 : 1
      const [x0, y0, x1, y1] = [Math.min(p[0], q[0]) - CLEAR, Math.min(p[1], q[1]) - CLEAR, Math.max(p[0], q[0]) + CLEAR, Math.max(p[1], q[1]) + CLEAR]
      for (const grid of [this.borders, this.lines]) {
        grid.near(x0, y0, x1, y1, ([r, s]) => {
          if (!overlaps(p, q, r, s, CLEAR - 1)) return
          for (const by of [-1, 1, -2, 2, -3, 3].map((k) => k * CLEAR)) {
            const at = r[axis] + by
            const moved = points.map((v, j): Pt => (j !== i && j !== i - 1 ? v : axis ? [v[0], at] : [at, v[1]]))
            const short = [moved[0]!, moved[last]!].some((end, k) => {
              const next = moved[k ? last - 1 : 1]!
              return Math.abs(end[0] - next[0]) + Math.abs(end[1] - next[1]) < CLEAR
            })
            if (!short && !crossesOwn(moved, ends)) out.push(moved)
          }
        })
      }
    }
    return out
  }

  /** 두 노드 사이에 걸친 장애물을 모두 피할 수 있는 우회 높이 */
  around(from: Node, to: Node): Around {
    const [a, b] = [boxOf(from), boxOf(to)]
    const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x + a.w, b.x + b.w)]
    const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y + a.h, b.y + b.h)]
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity]
    const [xs, ys]: [number[], number[]] = [[], []]
    let low = 0
    for (let high = this.byX.length; low < high;) {
      const mid = (low + high) >> 1
      if (this.byX[mid]!.x > x0 - this.widest) high = mid
      else low = mid + 1
    }
    for (let i = low; i < this.byX.length && this.byX[i]!.x < x1; i++) {
      const n = this.byX[i]!
      if (n.x + n.w <= x0) continue
      top = Math.min(top, n.y)
      bottom = Math.max(bottom, n.y + n.h)
      if (n.y >= y1 || n.y + n.h <= y0) continue
      xs.push(n.x - CLEAR, n.x + n.w + CLEAR)
      ys.push(n.y - CLEAR, n.y + n.h + CLEAR)
      left = Math.min(left, n.x)
      right = Math.max(right, n.x + n.w)
    }
    return { left: left - GAP, right: right + GAP, top: top - GAP, bottom: bottom + GAP, xs, ys }
  }
}

/** 이미 찾은 경로보다 나빠지는 순간 그만 센다. */
function cost(points: Pt[], a: Node, b: Node, { nodes, lines, borders }: Surroundings, limit = Infinity) {
  let total = points.length * 40
  const parts = segments(points)
  for (const [p, q] of parts) total += Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])
  for (const [p, q] of parts) {
    if (total >= limit) return total
    const [x0, y0, x1, y1] = [Math.min(p[0], q[0]) - 6, Math.min(p[1], q[1]) - 6, Math.max(p[0], q[0]) + 6, Math.max(p[1], q[1]) + 6]
    nodes.near(x0, y0, x1, y1, (n) => {
      if (n !== a && n !== b && segmentHitsNode(p, q, boxOf(n))) total += BLOCKED
      return total >= limit
    })
    lines.near(x0, y0, x1, y1, ([r, s]) => {
      total += overlaps(p, q, r, s) ? 600 : overlaps(p, q, r, s, CLEAR - 2) ? 60 : crosses(p, q, r, s) ? 150 : 0
      return total >= limit
    })
    borders.near(x0, y0, x1, y1, ([r, s]) => {
      if (overlaps(p, q, r, s)) total += 400
      return total >= limit
    })
  }
  return total
}

function bestRoute(a: Node, b: Node, place: Surroundings, fixed?: Fixed) {
  const around = place.around(a, b)
  let best: Route | undefined
  let bestCost = Infinity
  const pick = (route: Route) => {
    const c = cost(route.points, a, b, place, bestCost)
    // 길이가 같은 후보의 우열을 소수점 오차가 정하지 않게 한다. 같으면 먼저 적힌 후보를 쓴다.
    if (!best || c < bestCost - 1e-6) [best, bestCost] = [route, c]
  }
  candidates(a, b, around, fixed).forEach(pick)
  if (bestCost >= BLOCKED) detours(a, b, around, fixed).forEach(pick)
  // 하나를 떼면 다른 것에 붙을 수 있어, 더 나아지지 않을 때까지 되풀이한다.
  for (let i = 0; i < 4; i++) {
    const before: Route = best!
    for (const points of place.apart(before.points, [boxOf(a), boxOf(b)])) pick({ ...before, points })
    if (best === before) break
  }
  return best!
}

/** 자기를 가리키는 선. 오른쪽 위 모서리에 고리로 그려 다른 선이 드나드는 변의 가운데를 비워 둔다. */
function loopAt(n: Node): Pt[] {
  const { x, y, w } = boxOf(n)
  const [right, top] = [x + w + 22, y - 22]
  return [
    [x + w, y + 20],
    [right, y + 20],
    [right, top],
    [x + w - 28, top],
    [x + w - 28, y],
  ]
}

/**
 * 모든 연결선의 경로를 계산한다. 먼저 어느 변으로 나갈지 정하고,
 * 같은 변을 쓰는 선끼리 포트를 벌린 뒤 최종 경로를 구한다.
 */
export function routeEdges(doc: Doc): Map<string, Pt[]> {
  const place = new Surroundings(doc)
  const messages = drawnMessages(doc)
  const drawn = Object.values(doc.edges).filter((e) => doc.nodes[e.from] && doc.nodes[e.to] && !messages.has(e.id))
  const edges = drawn.filter((e) => e.from !== e.to)
  const sides = new Map<string, Route>()
  /** 사람이 옮긴 선 */
  const manual = new Set<string>()
  const ports = new Map<string, { edge: Edge; end: 'from' | 'to'; toward: number }[]>()

  for (const edge of edges) {
    const a = doc.nodes[edge.from]!
    const b = doc.nodes[edge.to]!
    const bent = edge.route && bentPath(a, b, edge.route)
    const kept = bent && !crossesOwn(bent, [boxOf(a), boxOf(b)])
    if (kept) manual.add(edge.id)
    const route = kept ? { ...edge.route!, points: bent } : bestRoute(a, b, place)
    sides.set(edge.id, route)
    for (const [end, self, other] of [
      ['from', a, b],
      ['to', b, a],
    ] as const) {
      const vertical = route[end] === 'l' || route[end] === 'r'
      const key = `${self.id}:${route[end]}`
      const list = ports.get(key) ?? []
      list.push({ edge, end, toward: center(other)[vertical ? 1 : 0] })
      ports.set(key, list)
    }
  }

  const offsets = new Map<string, number>()
  for (const [key, list] of ports) {
    list.sort((p, q) => p.toward - q.toward)
    const room = Math.min(PORT_STEP, portRoom(doc.nodes[key.slice(0, -2)]!) / Math.max(1, list.length - 1))
    list.forEach((p, i) => offsets.set(`${p.edge.id}:${p.end}`, (i - (list.length - 1) / 2) * room))
  }

  const routes = new Map([...messages].map(([id, { points }]) => [id, points]))
  for (const e of drawn) if (e.from === e.to) routes.set(e.id, loopAt(doc.nodes[e.from]!))
  for (const points of routes.values()) place.draw(points)
  // 사람이 옮긴 선을 먼저 그어, 나머지가 피해 가게 한다.
  for (const edge of manual.size ? edges.sort((a, b) => Number(manual.has(b.id)) - Number(manual.has(a.id))) : edges) {
    const a = doc.nodes[edge.from]!
    const b = doc.nodes[edge.to]!
    const { from, to } = sides.get(edge.id)!
    let offsetA = offsets.get(`${edge.id}:from`)!
    let offsetB = offsets.get(`${edge.id}:to`)!
    // 거의 마주 보는 포트는 한 직선에 맞춘다. 몇 픽셀짜리 꺾임이 생기지 않게 한다.
    const axis = from === 'l' || from === 'r' ? 1 : 0
    const gap = center(a)[axis] + offsetA - (center(b)[axis] + offsetB)
    if (gap !== 0 && Math.abs(gap) <= PORT_STEP * 1.5) {
      if (ports.get(`${b.id}:${to}`)!.length === 1) offsetB += gap
      else if (ports.get(`${a.id}:${from}`)!.length === 1) offsetA -= gap
    }
    const points = manual.has(edge.id) ? simplify(bentPath(a, b, edge.route!, offsetA, offsetB)) : bestRoute(a, b, place, { from, to, offsetA, offsetB }).points
    routes.set(edge.id, points)
    place.draw(points)
  }
  return routes
}

/** 배치가 얼마나 얽혀 있는지 잰다. 선이 서로 만나거나 노드를 지날수록, 길고 많이 꺾일수록 크다. */
export function tangle(doc: Doc): number {
  const place = new Surroundings(doc)
  let total = 0
  for (const [id, points] of routeEdges(doc)) {
    const { from, to } = doc.edges[id]!
    total += cost(points, doc.nodes[from]!, doc.nodes[to]!, place)
    place.draw(points)
  }
  return total
}

/** 다 그린 그림에서 읽기 어려운 곳을 센다. 가려진 이름, 상자를 지나는 선, 서로 겹치거나 테두리에 묻힌 선이다. */
export function flaws(doc: Doc): number {
  const place = new Surroundings(doc)
  const routes = routeEdges(doc)
  let total = 0
  for (const [id, points] of routes) {
    const { from, to } = doc.edges[id]!
    for (const [p, q] of segments(points)) {
      const [x0, y0, x1, y1] = [Math.min(p[0], q[0]) - 6, Math.min(p[1], q[1]) - 6, Math.max(p[0], q[0]) + 6, Math.max(p[1], q[1]) + 6]
      place.nodes.near(x0, y0, x1, y1, (n) => void (n.id !== from && n.id !== to && segmentHitsNode(p, q, boxOf(n)) && (total += 5)))
      for (const grid of [place.lines, place.borders]) grid.near(x0, y0, x1, y1, ([r, s]) => void (overlaps(p, q, r, s) && (total += 3)))
    }
    place.draw(points)
  }
  // 글자 폭이 가장 넓은 테마에서도 가려지지 않아야 한다.
  const theme = Object.values(themes).reduce((a, b) => (b.font.scale * b.font.advance > a.font.scale * a.font.advance ? b : a))
  for (const label of labelsOf(doc, routes, theme).values()) total += label.hidden
  return total
}
