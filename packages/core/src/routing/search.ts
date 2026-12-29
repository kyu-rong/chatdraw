import type { Pt } from '../geometry/geometry.ts'

/** Where a path can begin or end: straight out of a side, and what that first part costs. */
export interface Exit<T> {
  port: Pt
  out: Pt
  key: T
  cost: number
}

interface Step<T> {
  /** Cost so far, plus what is left at least. That counts for more, to go toward the end first instead of comparing every way there. */
  rank: number
  cost: number
  x: number
  y: number
  axis: 0 | 1
  from: Exit<T>
  back?: Step<T>
}

/** Places closer than this count as one. */
const NEAR = 5
// ponytail: gives up after this many steps, and the arrow keeps its usual shape. Search from both ends if large drawings need more.
const MOST = 4000
/** How much more the rest of the way counts than the way so far. At 1 the path is the very best but takes twice as long to find. */
const EAGER = 1.5

const axisOf = ({ port, out }: Exit<unknown>) => (port[0] === out[0] ? 1 : 0)
/** Whether a part from p to q goes back over the first part of an exit */
const backOver = ({ port, out }: Exit<unknown>, p: Pt, q: Pt) => (port[0] - out[0]) * (q[0] - p[0]) + (port[1] - out[1]) * (q[1] - p[1]) > 0
/** The places to try, in order. Those next to another one are left out, except where a path has to begin or end. */
const placesOf = (values: number[], needed: number[]) => {
  const keep = [...new Set(needed)]
  const rest = values.sort((a, b) => a - b).filter((v) => keep.every((k) => Math.abs(k - v) >= NEAR))
  let last = -Infinity
  return [...keep, ...rest.filter((v) => v - last >= NEAR && ((last = v), true))].sort((a, b) => a - b)
}

/**
 * Finds a cheap path along the given vertical (xs) and horizontal (ys) lines, for when none of the usual shapes fits (A*).
 * weigh gives the cost of a straight part. Paths that cost limit or more are not followed, which keeps the search near both ends. Stops at the first one that arrives.
 */
export function search<T>(starts: Exit<T>[], ends: Exit<T>[], across: number[], down: number[], weigh: (p: Pt, q: Pt) => number, bend: number, limit: number) {
  const all = [...starts, ...ends]
  const [xs, ys] = [
    placesOf(
      across,
      all.map((e) => e.out[0]),
    ),
    placesOf(
      down,
      all.map((e) => e.out[1]),
    ),
  ]
  /** The least that is left from here: the distance, and a bend unless the end is straight ahead */
  const left = (x: number, y: number, axis: 0 | 1) =>
    Math.min(
      ...ends.map((e) => {
        const [dx, dy] = [Math.abs(xs[x]! - e.out[0]), Math.abs(ys[y]! - e.out[1])]
        return dx + dy + e.cost + ((axis ? dx : dy) || axisOf(e) !== axis ? bend : 0)
      }),
    )
  /** Cheapest last */
  const open: Step<T>[] = []
  const known = new Map<number, number>()
  const add = (step: Omit<Step<T>, 'rank'>) => {
    const key = (step.x * ys.length + step.y) * 2 + step.axis
    const more = left(step.x, step.y, step.axis)
    if (step.cost + more >= limit || step.cost >= (known.get(key) ?? Infinity)) return
    known.set(key, step.cost)
    const rank = step.cost + more * EAGER
    let low = 0
    for (let high = open.length; low < high;) {
      const mid = (low + high) >> 1
      // Of equal ones, the newest goes on first. It is the furthest along.
      if (open[mid]!.rank >= rank) low = mid + 1
      else high = mid
    }
    open.splice(low, 0, { ...step, rank })
  }
  const weights = new Map<number, number>()
  const between = (x: number, y: number, axis: 0 | 1) => {
    const key = (x * ys.length + y) * 2 + axis
    let cost = weights.get(key)
    if (cost === undefined) weights.set(key, (cost = weigh([xs[x]!, ys[y]!], axis ? [xs[x]!, ys[y + 1]!] : [xs[x + 1]!, ys[y]!])))
    return cost
  }
  for (const from of starts) add({ cost: from.cost, x: xs.indexOf(from.out[0]), y: ys.indexOf(from.out[1]), axis: axisOf(from), from })
  let best: { cost: number; step: Step<T>; to: Exit<T> } | undefined
  let count = 0
  for (let step = open.pop(); step && !best && count < MOST; step = open.pop(), count++) {
    const { x, y, axis, cost } = step
    if (cost > known.get((x * ys.length + y) * 2 + axis)!) continue
    for (const to of ends) {
      if (to.out[0] !== xs[x] || to.out[1] !== ys[y]) continue
      const { back } = step
      if (back && backOver(to, to.out, [xs[back.x]!, ys[back.y]!])) continue
      const whole = cost + to.cost + (axisOf(to) === axis ? 0 : bend)
      if (whole < (best?.cost ?? limit)) best = { cost: whole, step, to }
    }
    for (const next of [0, 1] as const)
      for (const by of [-1, 1]) {
        const [i, j] = next ? [x, y + by] : [x + by, y]
        if (i < 0 || j < 0 || i >= xs.length || j >= ys.length) continue
        if (step.back?.x === i && step.back.y === j) continue
        if (!step.back && backOver(step.from, step.from.out, [xs[i]!, ys[j]!])) continue
        add({ cost: cost + between(Math.min(x, i), Math.min(y, j), next) + (next === axis ? 0 : bend), x: i, y: j, axis: next, from: step.from, back: step })
      }
  }
  if (!best) return
  const points: Pt[] = [best.to.port]
  for (let step: Step<T> | undefined = best.step; step; step = step.back) points.unshift([xs[step.x]!, ys[step.y]!])
  return { from: best.step.from.key, to: best.to.key, points: [best.step.from.port, ...points] }
}
