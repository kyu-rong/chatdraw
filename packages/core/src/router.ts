import { NODE_H, NODE_W, type Doc, type Edge, type Node } from './model.ts'

export type Pt = [number, number]
type PortSide = 'l' | 'r' | 't' | 'b'

const GAP = 24
const PORT_STEP = 18

const center = (n: Node): Pt => [n.x + NODE_W / 2, n.y + NODE_H / 2]
const port = (n: Node, side: PortSide, offset: number): Pt => {
  const [cx, cy] = center(n)
  if (side === 'l') return [n.x, cy + offset]
  if (side === 'r') return [n.x + NODE_W, cy + offset]
  if (side === 't') return [cx + offset, n.y]
  return [cx + offset, n.y + NODE_H]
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

function candidates(a: Node, b: Node, offsetA: number, offsetB: number, around: { top: number; bottom: number; left: number; right: number }): Route[] {
  const out: Route[] = []
  const add = (from: PortSide, to: PortSide, build: (s: Pt, e: Pt) => Pt[]) => {
    const s = port(a, from, offsetA)
    const e = port(b, to, offsetB)
    out.push({ from, to, points: simplify([s, ...build(s, e), e]) })
  }
  const fractions = [0.5, 0.35, 0.65, 0.2, 0.8]
  const right = b.x - (a.x + NODE_W)
  const left = a.x - (b.x + NODE_W)
  const down = b.y - (a.y + NODE_H)
  const up = a.y - (b.y + NODE_H)
  if (Math.max(right, left) >= GAP) {
    const [from, to]: PortSide[] = right >= GAP ? ['r', 'l'] : ['l', 'r']
    for (const f of fractions) add(from!, to!, (s, e) => [[s[0] + (e[0] - s[0]) * f, s[1]], [s[0] + (e[0] - s[0]) * f, e[1]]])
  }
  if (Math.max(down, up) >= GAP) {
    const [from, to]: PortSide[] = down >= GAP ? ['b', 't'] : ['t', 'b']
    for (const f of fractions) add(from!, to!, (s, e) => [[s[0], s[1] + (e[1] - s[1]) * f], [e[0], s[1] + (e[1] - s[1]) * f]])
  }
  if (Math.max(right, left) >= GAP && Math.max(down, up) >= GAP) {
    const h: PortSide = right >= GAP ? 'r' : 'l'
    const v: PortSide = down >= GAP ? 'b' : 't'
    add(h, v === 'b' ? 't' : 'b', (s, e) => [[e[0], s[1]]])
    add(v, h === 'r' ? 'l' : 'r', (s, e) => [[s[0], e[1]]])
  }
  // 여러 선이 같은 쪽으로 돌아갈 때 겹치지 않도록 높이를 몇 가지 준비한다.
  for (const extra of [0, 14, 28]) {
    add('t', 't', (s, e) => [[s[0], around.top - extra], [e[0], around.top - extra]])
    add('b', 'b', (s, e) => [[s[0], around.bottom + extra], [e[0], around.bottom + extra]])
    add('l', 'l', (s, e) => [[around.left - extra, s[1]], [around.left - extra, e[1]]])
    add('r', 'r', (s, e) => [[around.right + extra, s[1]], [around.right + extra, e[1]]])
  }
  return out
}

const segmentHitsNode = (p: Pt, q: Pt, n: Node, pad = 6) =>
  Math.min(p[0], q[0]) < n.x + NODE_W + pad &&
  Math.max(p[0], q[0]) > n.x - pad &&
  Math.min(p[1], q[1]) < n.y + NODE_H + pad &&
  Math.max(p[1], q[1]) > n.y - pad

/** 평행한 두 선분이 겹쳐 하나의 선처럼 보이는지 확인한다. */
const overlaps = (p: Pt, q: Pt, r: Pt, s: Pt) => {
  for (const axis of [0, 1] as const) {
    const other = axis === 0 ? 1 : 0
    if (p[axis] !== q[axis] || r[axis] !== s[axis] || Math.abs(p[axis] - r[axis]) > 6) continue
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

function cost(route: Route, a: Node, b: Node, nodes: Node[], drawn: Pt[][]) {
  let total = route.points.length * 40
  for (const [p, q] of segments(route.points)) {
    total += Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])
    for (const n of nodes) if (n !== a && n !== b && segmentHitsNode(p, q, n)) total += 5000
    for (const other of drawn) for (const [r, s] of segments(other)) total += overlaps(p, q, r, s) ? 600 : crosses(p, q, r, s) ? 150 : 0
  }
  return total
}

function bestRoute(a: Node, b: Node, nodes: Node[], drawn: Pt[][], fixed?: { from: PortSide; to: PortSide; offsetA: number; offsetB: number }) {
  // 두 노드 사이에 걸친 장애물을 모두 피할 수 있는 우회 높이
  const near = nodes.filter((n) => n.x < Math.max(a.x, b.x) + NODE_W && n.x + NODE_W > Math.min(a.x, b.x))
  const level = nodes.filter((n) => n.y < Math.max(a.y, b.y) + NODE_H && n.y + NODE_H > Math.min(a.y, b.y) && n.x < Math.max(a.x, b.x) + NODE_W && n.x + NODE_W > Math.min(a.x, b.x))
  const around = {
    left: Math.min(...level.map((n) => n.x)) - GAP,
    right: Math.max(...level.map((n) => n.x)) + NODE_W + GAP,
    top: Math.min(...near.map((n) => n.y)) - GAP,
    bottom: Math.max(...near.map((n) => n.y)) + NODE_H + GAP,
  }
  let list = candidates(a, b, fixed?.offsetA ?? 0, fixed?.offsetB ?? 0, around)
  if (fixed) list = list.filter((r) => r.from === fixed.from && r.to === fixed.to)
  let best = list[0]!
  let bestCost = Infinity
  for (const route of list) {
    const c = cost(route, a, b, nodes, drawn)
    if (c < bestCost) [best, bestCost] = [route, c]
  }
  return best
}

/**
 * 모든 연결선의 경로를 계산한다. 먼저 어느 변으로 나갈지 정하고,
 * 같은 변을 쓰는 선끼리 포트를 벌린 뒤 최종 경로를 구한다.
 */
export function routeEdges(doc: Doc): Map<string, Pt[]> {
  const nodes = Object.values(doc.nodes)
  const edges = Object.values(doc.edges).filter((e) => doc.nodes[e.from] && doc.nodes[e.to])
  const sides = new Map<string, Route>()
  const ports = new Map<string, { edge: Edge; end: 'from' | 'to'; toward: number }[]>()

  for (const edge of edges) {
    const a = doc.nodes[edge.from]!
    const b = doc.nodes[edge.to]!
    const route = bestRoute(a, b, nodes, [])
    sides.set(edge.id, route)
    for (const [end, self, other] of [['from', a, b], ['to', b, a]] as const) {
      const vertical = route[end] === 'l' || route[end] === 'r'
      const key = `${self.id}:${route[end]}`
      const list = ports.get(key) ?? []
      list.push({ edge, end, toward: center(other)[vertical ? 1 : 0] })
      ports.set(key, list)
    }
  }

  const offsets = new Map<string, number>()
  for (const list of ports.values()) {
    list.sort((p, q) => p.toward - q.toward)
    const room = Math.min(PORT_STEP, (NODE_H - 24) / Math.max(1, list.length - 1))
    list.forEach((p, i) => offsets.set(`${p.edge.id}:${p.end}`, (i - (list.length - 1) / 2) * room))
  }

  const routes = new Map<string, Pt[]>()
  const drawn: Pt[][] = []
  for (const edge of edges) {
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
    const { points } = bestRoute(a, b, nodes, drawn, { from, to, offsetA, offsetB })
    routes.set(edge.id, points)
    drawn.push(points)
  }
  return routes
}

/** 배치가 얼마나 얽혀 있는지 잰다. 선이 서로 만나거나 노드를 지날수록, 길고 많이 꺾일수록 크다. */
export function tangle(doc: Doc): number {
  const nodes = Object.values(doc.nodes)
  const drawn: Pt[][] = []
  let total = 0
  for (const [id, points] of routeEdges(doc)) {
    const { from, to } = doc.edges[id]!
    total += cost({ from: 'r', to: 'l', points }, doc.nodes[from]!, doc.nodes[to]!, nodes, drawn)
    drawn.push(points)
  }
  return total
}
