import { endOf, groupBoxes, outlineBoxes, titleBoxes, zoneBoxes, type End } from '../geometry/boxes.ts'
import { boxOf, portOf, type Box, type PortSide, type Pt } from '../geometry/geometry.ts'
import { Grid } from '../geometry/grid.ts'
import { drawnMessages } from '../geometry/messages.ts'
import type { Doc, Edge, Node } from '../model/model.ts'
import { widest } from '../model/themes.ts'
import { bentPath, crossesOwn } from './bends.ts'
import { fitsOnOneLine, labelsOf } from './labels.ts'

const GAP = 24
const PORT_STEP = 18
/** How far lines keep from borders and other lines. It is halfway between a shape and the border of its group. */
const CLEAR = 12
/** What it costs to run along another arrow, compared with a path of that length */
const OVERLAP = 600
/** The penalty for a line that crosses another shape */
const BLOCKED = 5000
/** Passing a shape so closely that the line looks like a part of it */
const STUCK = 60
/** The penalty for a line through the title of a group. It only moves a path that was already chosen, so it never adds a bend. */
const TITLED = 140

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
  /** It turns once and then runs straight into a long side. */
  once?: boolean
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
  /** Right beside the shapes in between. Blocked paths step aside to here. */
  xs: number[]
  ys: number[]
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

/** Used only when every other path crosses a shape. It first exits to the free space at each end, then goes around the outside. */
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
  if (fixed?.once) add(fixed.from!, fixed.to!, (s, e) => [axisOf(fixed.from!) ? [e[0], s[1]] : [s[0], e[1]]])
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
/** Paths between any two sides, also those facing away from each other. Used when a person chose a side. */
function anySides(a: Node, b: Node, around: Around, fixed?: Fixed): Route[] {
  const { out, add } = collect(a, b, fixed)
  const exit = ([x, y]: Pt, side: PortSide): Pt => (side === 'l' ? [x - GAP, y] : side === 'r' ? [x + GAP, y] : side === 't' ? [x, y - GAP] : [x, y + GAP])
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
    for (const t of titleBoxes(doc)) this.titles.add(t.x, t.y, t.x + t.w, t.y + t.h, t)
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

  /** Paths with a segment that runs along a border or another line, or through a title, moved to either side. The segments touching the shapes are not moved. */
  apart(points: Pt[], ends: Box[]): Pt[][] {
    const out: Pt[][] = []
    const last = points.length - 1
    for (let i = 2; i < last; i++) {
      const [p, q] = [points[i - 1]!, points[i]!]
      const axis = p[0] === q[0] ? 0 : 1
      const [x0, y0, x1, y1] = [Math.min(p[0], q[0]) - CLEAR, Math.min(p[1], q[1]) - CLEAR, Math.max(p[0], q[0]) + CLEAR, Math.max(p[1], q[1]) + CLEAR]
      const move = (at: number) => {
        const moved = points.map((v, j): Pt => (j !== i && j !== i - 1 ? v : axis ? [v[0], at] : [at, v[1]]))
        const short = [moved[0]!, moved[last]!].some((end, k) => {
          const next = moved[k ? last - 1 : 1]!
          return Math.abs(end[0] - next[0]) + Math.abs(end[1] - next[1]) < CLEAR
        })
        if (!short && !crossesOwn(moved, ends)) out.push(moved)
      }
      for (const grid of [this.borders, this.lines])
        grid.near(x0, y0, x1, y1, ([r, s]) => {
          if (overlaps(p, q, r, s, CLEAR - 1)) for (const k of [-1, 1, -2, 2, -3, 3]) move(r[axis] + k * CLEAR)
        })
      this.titles.near(x0, y0, x1, y1, (t) => {
        // Above the border of the group, or between the title and the boxes
        if (segmentHitsNode(p, q, t, 4)) for (const at of axis ? [t.y - 10 - CLEAR, t.y + t.h + 5] : [t.x - 14 - CLEAR, t.x + t.w + CLEAR]) move(at)
      })
    }
    return out
  }

  /** Whether a path runs along another arrow, so that the two look like one */
  shared(points: Pt[]) {
    let hit = false
    for (const [p, q] of segments(points))
      this.lines.near(Math.min(p[0], q[0]) - 6, Math.min(p[1], q[1]) - 6, Math.max(p[0], q[0]) + 6, Math.max(p[1], q[1]) + 6, ([r, s]) => (hit ||= overlaps(p, q, r, s)))
    return hit
  }

  /** How many shapes a path passes so closely that it looks stuck to them */
  stuck(points: Pt[], a: Node, b: Node) {
    let count = 0
    for (const [p, q] of segments(points))
      this.nodes.near(Math.min(p[0], q[0]) - CLEAR, Math.min(p[1], q[1]) - CLEAR, Math.max(p[0], q[0]) + CLEAR, Math.max(p[1], q[1]) + CLEAR, (n) => {
        if (n !== a && n !== b && segmentHitsNode(p, q, boxOf(n), CLEAR - 2)) count++
        return false
      })
    return count
  }

  /** Counts every part of the path that touches a title. If the last part has to, the one before it can still stay clear. */
  overTitle(points: Pt[]) {
    let parts = 0
    for (const [p, q] of segments(points)) {
      let hit = false
      this.titles.near(Math.min(p[0], q[0]) - 4, Math.min(p[1], q[1]) - 4, Math.max(p[0], q[0]) + 4, Math.max(p[1], q[1]) + 4, (t) => (hit ||= segmentHitsNode(p, q, t, 4)))
      if (hit) parts++
    }
    return parts * TITLED
  }

  /** Detour heights that avoid every obstacle between two nodes */
  around(from: End, to: End): Around {
    const [a, b] = [boxOf(from), boxOf(to)]
    const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x + a.w, b.x + b.w)]
    const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y + a.h, b.y + b.h)]
    // An end can be a group, which is larger than the nodes in it.
    let [left, right, top, bottom] = from.frame || to.frame ? [x0, x1, y0, y1] : [Infinity, -Infinity, Infinity, -Infinity]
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

/** Stops counting as soon as it is worse than the best path found. */
function cost(points: Pt[], a: Node, b: Node, { nodes, lines, borders }: Surroundings, limit = Infinity) {
  let total = points.length * 80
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
      total += overlaps(p, q, r, s) ? OVERLAP : overlaps(p, q, r, s, CLEAR - 2) ? 60 : crosses(p, q, r, s) ? 150 : 0
      return total >= limit
    })
    borders.near(x0, y0, x1, y1, ([r, s]) => {
      if (overlaps(p, q, r, s)) total += 400
      return total >= limit
    })
  }
  return total
}

function bestRoute(a: Node, b: Node, place: Surroundings, fixed?: Fixed, chosen = false) {
  const around = place.around(a, b)
  let best: Route | undefined
  let bestCost = Infinity
  const pick = (route: Route, extra = 0) => {
    const c = extra + cost(route.points, a, b, place, bestCost - extra)
    // Rounding errors must not decide between candidates of equal length. On a tie, use the one listed first.
    if (!best || c < bestCost - 1e-6) [best, bestCost] = [route, c]
  }
  const ends = [boxOf(a), boxOf(b)]
  const clear = ({ points }: Route) => !chosen || !crossesOwn(points, ends)
  candidates(a, b, around, fixed)
    .filter(clear)
    .forEach((r) => pick(r))
  if (chosen) {
    const routes = anySides(a, b, around, fixed)
    routes.filter(clear).forEach((r) => pick(r))
    // Shapes that touch may leave no free path.
    if (!best) routes.forEach((r) => pick(r))
  }
  if (bestCost >= BLOCKED)
    detours(a, b, around, fixed)
      .filter(clear)
      .forEach((r) => pick(r))
  // Moving one away can bring it next to another, so repeat until nothing improves.
  bestCost += place.overTitle(best!.points)
  for (let i = 0; i < 4; i++) {
    const before: Route = best!
    for (const points of place.apart(before.points, ends)) pick({ ...before, points }, place.overTitle(points))
    if (best === before) break
  }
  return best!
}

/**
 * Ways past what stands between a shape and a group or bar: out of the side of the shape that is free, then straight into
 * the long side, wherever that is. The long side can be met anywhere, so one bend is enough.
 */
function turnsOnce(a: End, b: End, place: Surroundings): Fixed[] {
  const around = place.around(a, b)
  const out: Fixed[] = []
  for (const [self, other] of [
    [a, b],
    [b, a],
  ] as const) {
    const [long, box] = [boxOf(self), boxOf(other)]
    const { right, left, down, up } = gaps(self, other)
    for (const axis of [0, 1] as const) {
      const side: PortSide | undefined = axis ? (right >= GAP ? 'r' : left >= GAP ? 'l' : undefined) : down >= GAP ? 'b' : up >= GAP ? 't' : undefined
      if (!side || !isLong(self, axis)) continue
      const [from, size] = axis ? (['y', 'h'] as const) : (['x', 'w'] as const)
      // Nothing to go around if a straight line fits.
      const [start, end] = [Math.max(long[from], box[from]), Math.min(long[from] + long[size], box[from] + box[size])]
      const ends = [
        side === 'r' ? long.x + long.w : side === 'l' ? long.x : side === 'b' ? long.y + long.h : long.y,
        side === 'r' ? box.x : side === 'l' ? box.x + box.w : side === 'b' ? box.y : box.y + box.h,
      ]
      const line = ends.map((v): Pt => (axis ? [v, (start + end) / 2] : [(start + end) / 2, v]))
      if (end > start && cost(line, self, other, place) < BLOCKED) continue
      const passes = (axis ? around.ys : around.xs).map((v, i) => v + (i % 2 ? GAP - CLEAR : CLEAR - GAP))
      for (const at of [box[from] - GAP, box[from] + box[size] + GAP, ...passes]) {
        const before = at <= box[from] - GAP
        if ((!before && at < box[from] + box[size] + GAP) || at < long[from] + CLEAR || at > long[from] + long[size] - CLEAR) continue
        const exit: PortSide = axis ? (before ? 't' : 'b') : before ? 'l' : 'r'
        const offset = at - center(self)[axis]
        out.push(self === a ? { from: side, to: exit, offsetA: offset, offsetB: 0, once: true } : { from: exit, to: side, offsetA: 0, offsetB: offset, once: true })
      }
    }
  }
  return out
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
 * Three or more arrows between a shape and what lies on one side of it share that side: a gateway hands out its requests in one place,
 * results come together in one place, and the ways out of a review are next to each other in order. One bend fewer is not worth losing that.
 */
function keepTogether(doc: Doc, edges: Edge[], sides: Map<string, Route>, place: Surroundings) {
  const facing = { r: 'right', l: 'left', b: 'down', t: 'up' } as const
  const ends = edges.flatMap((e) => [
    { e, end: 'from' as const, other: 'to' as const },
    { e, end: 'to' as const, other: 'from' as const },
  ])
  /** Ends that already share a side */
  const held = new Set<string>()
  const shapes = Object.entries(Object.groupBy(ends, ({ e, end }) => e[end])) as [string, typeof ends][]
  for (const [id, touching] of shapes.sort(([, p], [, q]) => q.length - p.length)) {
    if (touching.length < 3) continue
    const self = endOf(doc, id)!
    const often = (side: PortSide) => touching.filter(({ e, end }) => sides.get(e.id)![end] === side).length
    for (const side of (['r', 'b', 'l', 't'] as const).toSorted((p, q) => often(q) - often(p))) {
      const together = touching.flatMap(({ e, end, other }) => {
        const now = sides.get(e.id)!
        if (now[end] === side) return [{ e, end, route: now }]
        if (held.has(`${e.id}:${end}`) || gaps(self, endOf(doc, e[other])!)[facing[side]] < GAP) return []
        const [a, b] = [endOf(doc, e.from)!, endOf(doc, e.to)!]
        const route = bestRoute(a, b, place, { [end]: side, offsetA: 0, offsetB: 0 })
        // One that has to go around other shapes skips ahead, so it keeps its own way.
        const fits = route.points.length <= 4 && cost(route.points, a, b, place) < BLOCKED && (!held.has(`${e.id}:${other}`) || route[other] === now[other])
        return fits ? [{ e, end, route }] : []
      })
      if (together.length < 3) continue
      for (const { e, end, route } of together) {
        sides.set(e.id, route)
        held.add(`${e.id}:${end}`)
      }
    }
  }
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
  /** Arrows that turn once into a long side */
  const once = new Set<string>()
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
    if (!kept && !edge.sides && route.points.length > 3) {
      const price = ({ points }: Route) => cost(points, a, b, place)
      const ways = turnsOnce(a, b, place).map((way) => bestRoute(a, b, place, way))
      const best = [route, ...ways.filter(({ points }) => points.length === 3 && !place.overTitle(points))].reduce((x, y) => (price(y) < price(x) ? y : x))
      if (best !== route) once.add(edge.id)
      route = best
    }
    sides.set(edge.id, route)
  }
  keepTogether(
    doc,
    edges.filter((e) => !manual.has(e.id) && !once.has(e.id) && !e.sides),
    sides,
    place,
  )
  for (const edge of edges) {
    const a = endOf(doc, edge.from)!
    const b = endOf(doc, edge.to)!
    const route = sides.get(edge.id)!
    for (const [end, self, other] of [
      ['from', a, b],
      ['to', b, a],
    ] as const) {
      const axis = axisOf(route[end])
      const key = `${self.id}:${route[end]}`
      const list = ports.get(key) ?? []
      list.push({ edge, end, toward: once.has(edge.id) && isLong(self, axis) ? route.points.at(end === 'from' ? 0 : -1)![axis] : isLong(self, axis) ? across(self, other, axis) : center(other)[axis] })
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
  // Draw arrows moved by a person first, then those that have only one way to go, so that the rest go around them.
  const rank = (e: Edge) => (manual.has(e.id) ? 0 : once.has(e.id) ? 1 : 2)
  for (const edge of edges.sort((a, b) => rank(a) - rank(b))) {
    const a = endOf(doc, edge.from)!
    const b = endOf(doc, edge.to)!
    const { from, to } = sides.get(edge.id)!
    let offsetA = offsets.get(`${edge.id}:from`)!
    let offsetB = offsets.get(`${edge.id}:to`)!
    // Ports that almost face each other are aligned on a straight line, to avoid bends of a few pixels.
    const axis = axisOf(from)
    const gap = center(a)[axis] + offsetA - (center(b)[axis] + offsetB)
    if (gap !== 0 && Math.abs(gap) <= PORT_STEP * 1.5) {
      // Several arrows between the same two shapes move together.
      const only = (self: End, side: PortSide, other: End) => ports.get(`${self.id}:${side}`)!.every(({ edge: e }) => e.from === other.id || e.to === other.id)
      if (only(b, to, a)) offsetB += gap
      else if (only(a, from, b)) offsetA -= gap
    }
    let points: Pt[]
    if (manual.has(edge.id)) points = simplify(bentPath(a, b, edge.route!, offsetA, offsetB))
    else {
      points = bestRoute(a, b, place, { from, to, offsetA, offsetB, once: once.has(edge.id) }, Boolean(edge.sides)).points
      // Two arrows that enter a narrow gap from opposite sides overlap wherever they turn, so look for another side.
      if (!edge.sides && place.shared(points)) {
        const steps = [0, -PORT_STEP, PORT_STEP]
        const others = steps.flatMap((offsetA) => steps.map((offsetB) => bestRoute(a, b, place, { offsetA, offsetB }).points))
        const other = others.reduce((x, y) => (cost(y, a, b, place) < cost(x, a, b, place) ? y : x))
        if (cost(other, a, b, place) + OVERLAP / 2 < cost(points, a, b, place)) points = other
      }
      // A line right next to a shape looks like part of its border. Leave from another place if that takes no more bends.
      const stuck = edge.sides ? 0 : place.stuck(points, a, b)
      if (stuck) {
        const legs = (way: Pt[]) => segments(way).every(([p, q]) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) >= GAP)
        // Next to other arrows on the same side it would be hard to tell them apart.
        const alone = (id: string, side: PortSide) => (ports.get(`${id}:${side}`) ?? []).every(({ edge: e }) => e.id === edge.id)
        const ways = [0, -1, 1, -2, 2]
          .flatMap((n) => [0, -1, 1].map((m) => bestRoute(a, b, place, { offsetA: n * PORT_STEP, offsetB: m * PORT_STEP }, true)))
          .filter((way) => alone(a.id, way.from) && alone(b.id, way.to))
          .map((way) => simplify(way.points))
        const free = ways.filter((way) => way.length <= simplify(points).length && legs(way) && place.stuck(way, a, b) < stuck && !place.overTitle(way) && !place.shared(way))
        const price = (way: Pt[]) => cost(way, a, b, place)
        if (free.length) {
          const other = free.reduce((x, y) => (price(y) < price(x) ? y : x))
          if (price(other) < price(points) + stuck * STUCK) points = other
        }
      }
    }
    // Moving a path aside can leave a leg without length, and such a corner cannot be drawn.
    points = simplify(points)
    // Between shapes that touch, nothing is left but the point where they meet.
    if (points.length === 1) points.push(points[0]!)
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

/** Counts what is hard to read in the finished drawing: hidden labels, lines through boxes, and lines that overlap each other or a border. */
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
  // Nothing should be hidden even in the theme with the widest text.
  for (const [id, label] of labelsOf(doc, routes, widest)) total += label.hidden + (label.lines.length > 1 && fitsOnOneLine(doc.edges[id]!.label!) ? 1 : 0)
  return total
}
