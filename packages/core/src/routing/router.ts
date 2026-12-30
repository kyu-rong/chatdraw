import { endOf, groupBoxes, outlineBoxes, titleBoxes, zoneBoxes, type End } from '../geometry/boxes.ts'
import { boxOf, portOf, type Box, type PortSide, type Pt } from '../geometry/geometry.ts'
import { Grid } from '../geometry/grid.ts'
import { drawnMessages } from '../geometry/messages.ts'
import type { Doc, Edge, Node } from '../model/model.ts'
import { widest } from '../model/themes.ts'
import { bentPath, crossesOwn } from './bends.ts'
import { fitsOnOneLine, labelsOf } from './labels.ts'
import { search } from './search.ts'

const GAP = 24
const PORT_STEP = 18
/** How far lines keep from borders and other lines. It is halfway between a shape and the border of its group. */
const CLEAR = 12
/** The penalty for a line that crosses another shape */
const BLOCKED = 5000
/** The penalty for a line over the title of a group */
const COVERED = 500
/** The penalty for a line right beside a shape, where it looks like a part of it */
const CLOSE = 150
const BEND = 40
/** How much more than a clear and direct path an arrow may cost before other shapes are tried */
const POOR = 400

const center = (n: Node): Pt => {
  const b = boxOf(n)
  return [b.x + b.w / 2, b.y + b.h / 2]
}
/** The width of a side that arrows can leave from. Round and pointed shapes use only the middle. */
const portRoom = (n: Node) => {
  const { w, h } = boxOf(n)
  const side = Math.min(w, h)
  return Math.max(0, n.shape === 'ellipse' || n.shape === 'diamond' ? side * 0.5 : side - 24)
}

/** The axis that a side runs along: x (0) or y (1) */
const axisOf = (side: PortSide) => (side === 'l' || side === 'r' ? 1 : 0)
/** Whether arrows can meet this side anywhere, not only near its middle: the long sides of a bar and every side of a group. */
const isLong = (n: End, axis: 0 | 1) => {
  const { w, h } = boxOf(n)
  return n.frame || (n.scale === 'wide' && (w >= h ? 0 : 1) === axis)
}
/** Where an arrow on a long side should go: right across from the other end, or the middle of what they share if both are long. */
const across = (self: End, other: End, axis: 0 | 1) => {
  if (!isLong(other, axis)) return center(other)[axis]
  const [a, b] = [boxOf(self), boxOf(other)]
  const [from, size] = axis ? (['y', 'h'] as const) : (['x', 'w'] as const)
  const [start, end] = [Math.max(a[from], b[from]), Math.min(a[from] + a[size], b[from] + b[size])]
  return end - start > CLEAR * 2 ? (start + end) / 2 : center(other)[axis]
}
/** Where an arrow meets a long side, so that it runs straight. */
const ontoLong = (self: End, other: End): { side: PortSide; offset: number } | undefined => {
  const { w, h } = boxOf(self)
  const { right, left, down, up } = gaps(self, other)
  for (const axis of [0, 1] as const) {
    const offset = across(self, other, axis) - center(self)[axis]
    if (!isLong(self, axis) || Math.abs(offset) > (axis ? h : w) / 2 - CLEAR) continue
    const side = axis ? (left >= GAP ? 'l' : right >= GAP ? 'r' : undefined) : up >= GAP ? 't' : down >= GAP ? 'b' : undefined
    if (side) return { side, offset }
  }
}

/** Sides and port positions already decided */
interface Fixed {
  from?: PortSide
  to?: PortSide
  offsetA: number
  offsetB: number
}

interface Route {
  from: PortSide
  to: PortSide
  points: Pt[]
}

/** Removes midpoints on a straight line and duplicate points. */
const simplify = (points: Pt[]): Pt[] => {
  const out: Pt[] = []
  const same = (p: Pt, q?: Pt) => q && p[0] === q[0] && p[1] === q[1]
  for (const p of points) {
    const a = out.at(-1)
    const b = out.at(-2)
    if (same(p, a)) continue
    if (a && b && ((a[0] === b[0] && a[0] === p[0]) || (a[1] === b[1] && a[1] === p[1]))) out.pop()
    if (!same(p, out.at(-1))) out.push(p)
  }
  // Both ends can be at the same point when two shapes overlap.
  return out.length > 1 ? out : [points[0]!, points.at(-1)!]
}

interface Around {
  top: number
  bottom: number
  left: number
  right: number
}

/** If the sides are already decided, collects only candidates that use them. */
function collect(a: Node, b: Node, fixed?: Fixed) {
  const out: Route[] = []
  const add = (from: PortSide, to: PortSide, build: (s: Pt, e: Pt) => Pt[]) => {
    if ((fixed?.from && from !== fixed.from) || (fixed?.to && to !== fixed.to)) return
    const s = portOf(a, from, fixed?.offsetA ?? 0)
    const e = portOf(b, to, fixed?.offsetB ?? 0)
    out.push({ from, to, points: simplify([s, ...build(s, e), e]) })
  }
  return { out, add }
}

/** How far b is from a in each direction */
const gaps = (a: Node, b: Node) => {
  const [p, q] = [boxOf(a), boxOf(b)]
  return { right: q.x - (p.x + p.w), left: p.x - (q.x + q.w), down: q.y - (p.y + p.h), up: p.y - (q.y + q.h) }
}

function candidates(a: Node, b: Node, around: Around, fixed?: Fixed): Route[] {
  const { out, add } = collect(a, b, fixed)
  // When the space is wide, divide it into more bend positions, so that several arrows do not overlap in one line.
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
  // Prepare several heights, so that arrows going around the same side do not overlap.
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

const SIDES: PortSide[] = ['r', 'l', 'b', 't']
/** Where an arrow that left from here can bend first */
const exit = ([x, y]: Pt, side: PortSide): Pt => (side === 'l' ? [x - GAP, y] : side === 'r' ? [x + GAP, y] : side === 't' ? [x, y - GAP] : [x, y + GAP])
/** Paths between any two sides, also those facing away from each other. Used when a person or a search chose the sides. */
function anySides(a: Node, b: Node, around: Around, fixed?: Fixed): Route[] {
  const { out, add } = collect(a, b, fixed)
  const { right, left, down, up } = gaps(a, b)
  const [p, q] = [boxOf(a), boxOf(b)]
  const xs = [around.left, around.right, ...(right > 0 ? [q.x - right / 2] : left > 0 ? [p.x - left / 2] : [])]
  const ys = [around.top, around.bottom, ...(down > 0 ? [q.y - down / 2] : up > 0 ? [p.y - up / 2] : [])]
  for (const from of SIDES)
    for (const to of SIDES) {
      const via = (build: (s: Pt, e: Pt) => Pt[]) =>
        add(from, to, (s, e) => {
          const [m, n] = [exit(s, from), exit(e, to)]
          return [m, ...build(m, n), n]
        })
      via((s, e) => [[e[0], s[1]]])
      via((s, e) => [[s[0], e[1]]])
      for (const x of xs)
        via((s, e) => [
          [x, s[1]],
          [x, e[1]],
        ])
      for (const y of ys)
        via((s, e) => [
          [s[0], y],
          [e[0], y],
        ])
    }
  return out
}

const segmentHitsNode = (p: Pt, q: Pt, n: Box, pad = 6) =>
  Math.min(p[0], q[0]) < n.x + n.w + pad && Math.max(p[0], q[0]) > n.x - pad && Math.min(p[1], q[1]) < n.y + n.h + pad && Math.max(p[1], q[1]) > n.y - pad

/** Checks whether two parallel segments overlap within near, looking like a single line. */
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

/** What is looked up again and again while choosing paths. Arrows are added as they are drawn. */
class Surroundings {
  nodes = new Grid<Node>()
  lines = new Grid<readonly [Pt, Pt]>()
  /** Borders of groups and zones. A line along one would be hidden by it. */
  borders = new Grid<readonly [Pt, Pt]>()
  titles = new Grid<Box>()
  /** Beside every shape and border, where a searched path can run */
  xs: number[] = []
  ys: number[] = []
  private byX: Box[]
  private widest: number

  constructor(doc: Doc) {
    const nodes = Object.values(doc.nodes)
    for (const { x, y, w, h } of [...groupBoxes(doc).values(), ...[...outlineBoxes(doc).values()].flat(), ...zoneBoxes(doc).values()]) {
      const corners: Pt[] = [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
        [x, y],
      ]
      for (const line of segments(corners)) this.add(this.borders, line)
    }
    for (const box of titleBoxes(doc).values()) this.titles.add(box.x, box.y, box.x + box.w, box.y + box.h, box)
    for (const { x, y, w, h } of [...nodes.map(boxOf), ...groupBoxes(doc).values(), ...titleBoxes(doc).values()]) {
      this.xs.push(x - CLEAR, x + w + CLEAR)
      this.ys.push(y - CLEAR, y + h + CLEAR)
    }
    this.byX = nodes.map(boxOf).sort((a, b) => a.x - b.x)
    this.widest = Math.max(0, ...this.byX.map((b) => b.w))
    for (const n of nodes) {
      const { x, y, w, h } = boxOf(n)
      this.nodes.add(x, y, x + w, y + h, n)
    }
  }

  draw(points: Pt[]) {
    for (const line of segments(points)) {
      this.add(this.lines, line)
      const [[x, y], [to]] = line
      if (x === to) this.xs.push(x - CLEAR, x + CLEAR)
      else this.ys.push(y - CLEAR, y + CLEAR)
    }
  }

  private add(grid: Grid<readonly [Pt, Pt]>, line: readonly [Pt, Pt]) {
    const [p, q] = line
    grid.add(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), line)
  }

  /** Paths with a segment that runs along a border or another line moved to either side. The segments touching the shapes are not moved. */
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
            const moved = simplify(points.map((v, j): Pt => (j !== i && j !== i - 1 ? v : axis ? [v[0], at] : [at, v[1]])))
            const short = [moved[0]!, moved.at(-1)!].some((end, k) => {
              const next = moved.at(k ? -2 : 1)!
              return Math.abs(end[0] - next[0]) + Math.abs(end[1] - next[1]) < CLEAR
            })
            if (!short && !crossesOwn(moved, ends)) out.push(moved)
          }
        })
      }
    }
    return out
  }

  /** Detour heights that avoid every obstacle between two nodes */
  around(from: End, to: End): Around {
    const [a, b] = [boxOf(from), boxOf(to)]
    const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x + a.w, b.x + b.w)]
    const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y + a.h, b.y + b.h)]
    // An end can be a group, which is larger than the nodes in it.
    let [left, right, top, bottom] = from.frame || to.frame ? [x0, x1, y0, y1] : [Infinity, -Infinity, Infinity, -Infinity]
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
      left = Math.min(left, n.x)
      right = Math.max(right, n.x + n.w)
    }
    return { left: left - GAP, right: right + GAP, top: top - GAP, bottom: bottom + GAP }
  }
}

/** What a straight part of an arrow costs besides its length. Stops counting at limit. */
function clashes(p: Pt, q: Pt, own: Node[], { nodes, lines, borders, titles }: Surroundings, limit = Infinity) {
  let total = 0
  const [x0, y0, x1, y1] = [Math.min(p[0], q[0]) - 6, Math.min(p[1], q[1]) - 6, Math.max(p[0], q[0]) + 6, Math.max(p[1], q[1]) + 6]
  nodes.near(x0 - 6, y0 - 6, x1 + 6, y1 + 6, (n) => {
    if (!own.includes(n)) total += segmentHitsNode(p, q, boxOf(n)) ? BLOCKED : segmentHitsNode(p, q, boxOf(n), CLEAR - 1) ? CLOSE : 0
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
  titles.near(x0, y0, x1, y1, (box) => {
    if (segmentHitsNode(p, q, box, 2)) total += COVERED
    return total >= limit
  })
  return total
}

/** Stops counting as soon as it is worse than the best path found. */
function cost(points: Pt[], a: Node, b: Node, place: Surroundings, limit = Infinity) {
  const parts = segments(points)
  let total = points.length * BEND + (crossesOwn(points, [boxOf(a), boxOf(b)]) ? BLOCKED : 0)
  for (const [p, q] of parts) total += Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])
  for (const [p, q] of parts) {
    if (total >= limit) return total
    total += clashes(p, q, [a, b], place, limit - total)
  }
  return total
}

/** A cheap path of any shape. Slower than the usual shapes, so it is used only when they are all poor. */
function freeRoute(a: End, b: End, place: Surroundings, limit: number, fixed?: Fixed): Route | undefined {
  const length = (p: Pt, q: Pt) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])
  const exits = (n: End, side: PortSide | undefined, offset = 0) =>
    (side ? [side] : SIDES).map((key) => {
      const port = portOf(n, key, offset)
      const out = exit(port, key)
      return { port, out, key, cost: GAP + clashes(port, out, [a, b], place) }
    })
  // A step ends where the next one begins, so what lies exactly there must count once: move it a little.
  const nudge = ([x, y]: Pt, vertical: boolean): Pt => (vertical ? [x, y + 0.01] : [x + 0.01, y])
  const weigh = (p: Pt, q: Pt) => {
    const [from, to] = [nudge(p, p[0] === q[0]), nudge(q, p[0] === q[0])]
    return length(p, q) + clashes(from, to, [], place, limit) + [a, b].filter((n) => segmentHitsNode(p, q, boxOf(n), CLEAR - 1)).length * BLOCKED
  }
  // The two ends count as points too.
  const found = search(exits(a, fixed?.from, fixed?.offsetA), exits(b, fixed?.to, fixed?.offsetB), place.xs, place.ys, weigh, BEND, limit - BEND * 2)
  return found && { ...found, points: simplify(found.points) }
}

function bestRoute(a: End, b: End, place: Surroundings, fixed?: Fixed, chosen = false) {
  const around = place.around(a, b)
  let best: Route | undefined
  let bestCost = Infinity
  const pick = (route: Route) => {
    const c = cost(route.points, a, b, place, bestCost)
    // Rounding errors must not decide between candidates of equal length. On a tie, use the one listed first.
    if (!best || c < bestCost - 1e-6) [best, bestCost] = [route, c]
  }
  const ends = [boxOf(a), boxOf(b)]
  candidates(a, b, around, fixed).forEach(pick)
  // The usual shapes have none for sides that face away from each other.
  if (chosen || !best) anySides(a, b, around, fixed).forEach(pick)
  const { right, left, down, up } = gaps(a, b)
  const least = Math.max(right, left, 0) + Math.max(down, up, 0) + BEND * 4
  if (bestCost > least + POOR) {
    const free = freeRoute(a, b, place, bestCost, fixed)
    if (free) pick(free)
  }
  // Moving one away can bring it next to another, so repeat until nothing improves.
  for (let i = 0; i < 4; i++) {
    const before: Route = best!
    for (const points of place.apart(before.points, ends)) pick({ ...before, points })
    if (best === before) break
  }
  return best!
}

/** An arrow to itself. It is drawn as a loop at the top right corner, to keep the middle of the sides free for other arrows. */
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
 * Computes the paths of all arrows. First decides which side each one leaves from,
 * then spreads the ports of arrows sharing a side and finds the final paths.
 */
export function routeEdges(doc: Doc): Map<string, Pt[]> {
  const place = new Surroundings(doc)
  const messages = drawnMessages(doc)
  const drawn = Object.values(doc.edges).filter((e) => endOf(doc, e.from) && endOf(doc, e.to) && !messages.has(e.id))
  const edges = drawn.filter((e) => e.from !== e.to)
  const sides = new Map<string, Route>()
  /** Arrows moved by a person */
  const manual = new Set<string>()
  const ports = new Map<string, { edge: Edge; end: 'from' | 'to'; toward: number }[]>()

  for (const edge of edges) {
    const a = endOf(doc, edge.from)!
    const b = endOf(doc, edge.to)!
    const bent = edge.route && bentPath(a, b, edge.route)
    const kept = bent && !crossesOwn(bent, [boxOf(a), boxOf(b)])
    if (kept) manual.add(edge.id)
    const [onA, onB] = edge.sides ? [] : [ontoLong(a, b), ontoLong(b, a)]
    const chosen = edge.sides ?? ((onA || onB) && { ...(onA && { from: onA.side }), ...(onB && { to: onB.side }) })
    const fixed = chosen && { ...chosen, offsetA: onA?.offset ?? 0, offsetB: onB?.offset ?? 0 }
    let route = kept ? { ...edge.route!, points: bent } : bestRoute(a, b, place, fixed, Boolean(edge.sides))
    // If something stands right across, another side may be free.
    if (!kept && (onA || onB) && cost(route.points, a, b, place) >= BLOCKED) {
      const other = bestRoute(a, b, place)
      if (cost(other.points, a, b, place) < BLOCKED) route = other
    }
    sides.set(edge.id, route)
    for (const [end, self, other] of [
      ['from', a, b],
      ['to', b, a],
    ] as const) {
      const axis = axisOf(route[end])
      const key = `${self.id}:${route[end]}`
      const list = ports.get(key) ?? []
      list.push({ edge, end, toward: isLong(self, axis) ? across(self, other, axis) : center(other)[axis] })
      ports.set(key, list)
    }
  }

  const offsets = new Map<string, number>()
  for (const [key, list] of ports) {
    list.sort((p, q) => p.toward - q.toward)
    const self = endOf(doc, key.slice(0, -2))!
    const room = Math.min(PORT_STEP, portRoom(self) / Math.max(1, list.length - 1))
    const axis = axisOf(key.at(-1) as PortSide)
    if (isLong(self, axis)) {
      const { w, h } = boxOf(self)
      const reach = (axis ? h : w) / 2 - CLEAR
      let last = -Infinity
      for (const p of list) {
        last = Math.max(last + PORT_STEP, Math.min(reach, Math.max(-reach, p.toward - center(self)[axis])))
        offsets.set(`${p.edge.id}:${p.end}`, last)
      }
    } else list.forEach((p, i) => offsets.set(`${p.edge.id}:${p.end}`, (i - (list.length - 1) / 2) * room))
  }

  const routes = new Map([...messages].map(([id, { points }]) => [id, points]))
  for (const e of drawn) if (e.from === e.to) routes.set(e.id, loopAt(endOf(doc, e.from)!))
  for (const points of routes.values()) place.draw(points)
  // Draw arrows moved by a person first, so that the rest go around them.
  for (const edge of manual.size ? edges.sort((a, b) => Number(manual.has(b.id)) - Number(manual.has(a.id))) : edges) {
    const a = endOf(doc, edge.from)!
    const b = endOf(doc, edge.to)!
    const { from, to } = sides.get(edge.id)!
    let offsetA = offsets.get(`${edge.id}:from`)!
    let offsetB = offsets.get(`${edge.id}:to`)!
    // Ports that almost face each other are aligned on a straight line, to avoid bends of a few pixels.
    const axis = axisOf(from)
    const gap = center(a)[axis] + offsetA - (center(b)[axis] + offsetB)
    if (gap !== 0 && Math.abs(gap) <= PORT_STEP * 1.5) {
      if (ports.get(`${b.id}:${to}`)!.length === 1) offsetB += gap
      else if (ports.get(`${a.id}:${from}`)!.length === 1) offsetA -= gap
    }
    const points = manual.has(edge.id) ? simplify(bentPath(a, b, edge.route!, offsetA, offsetB)) : bestRoute(a, b, place, { from, to, offsetA, offsetB }, Boolean(edge.sides)).points
    routes.set(edge.id, points)
    place.draw(points)
  }
  return routes
}

/** Measures how tangled a layout is. It grows when lines cross each other or nodes, and with length and bends. */
export function tangle(doc: Doc): number {
  const place = new Surroundings(doc)
  let total = 0
  for (const [id, points] of routeEdges(doc)) {
    const { from, to } = doc.edges[id]!
    total += cost(points, endOf(doc, from)!, endOf(doc, to)!, place)
    place.draw(points)
  }
  return total
}

/** Counts what is hard to read in the finished drawing: hidden labels, lines through boxes or titles, and lines that overlap each other or a border. */
export function flaws(doc: Doc): number {
  const place = new Surroundings(doc)
  const routes = routeEdges(doc)
  let total = 0
  for (const [id, points] of routes) {
    const { from, to } = doc.edges[id]!
    for (const [p, q] of segments(points)) {
      const [x0, y0, x1, y1] = [Math.min(p[0], q[0]) - 6, Math.min(p[1], q[1]) - 6, Math.max(p[0], q[0]) + 6, Math.max(p[1], q[1]) + 6]
      place.nodes.near(x0, y0, x1, y1, (n) => void (n.id !== from && n.id !== to && segmentHitsNode(p, q, boxOf(n)) && (total += 5)))
      place.titles.near(x0, y0, x1, y1, (box) => void (segmentHitsNode(p, q, box, 2) && (total += 3)))
      for (const grid of [place.lines, place.borders]) grid.near(x0, y0, x1, y1, ([r, s]) => void (overlaps(p, q, r, s) && (total += 3)))
    }
    place.draw(points)
  }
  // Nothing should be hidden even in the theme with the widest text.
  for (const [id, label] of labelsOf(doc, routes, widest)) total += label.hidden + (label.lines.length > 1 && fitsOnOneLine(doc.edges[id]!.label!) ? 1 : 0)
  return total
}
