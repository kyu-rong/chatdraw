import { GROUP, apart, groupBoxes, isInside } from '../geometry/boxes.ts'
import { boxOf, sizeOf } from '../geometry/geometry.ts'
import { NODE_H, NODE_W, type Doc } from '../model/model.ts'
import { flaws, tangle } from '../routing/router.ts'
import { flowOrder, neighbours, stack, type Block, type Link } from './flow.ts'
import { peersOf, type Peers, type Spot, type Twins } from './peers.ts'
import { DOWN_GAP, MARGIN, SCREEN, STEP_X, STEP_Y, collides, nearestFree, withPositions, type Layout, type Point } from './spacing.ts'

/** Structures with nested groups (cloud, flowchart) */

/**
 * How what is directly in a group is arranged. right and down follow the arrows, a number is a grid with that many columns,
 * and aside puts the largest block on the left with the rest flowing down beside it.
 */
type Way = 'right' | 'down' | 'aside' | number
export interface Plan {
  /** The way of each group. undefined is what is outside every group. */
  ways: Map<string | undefined, Way>
  /** Nodes that will be stretched into bars later */
  bars: Set<string>
  /** The block on the left of each group that is laid out aside. Once chosen it stays, even if another grows a little larger. */
  mains?: Map<string | undefined, string>
  /** Where each block was across the flow, so that neighbors never trade places */
  order?: Map<string, number>
  /** The places that are drawn side by side */
  twins?: Twins
  /** Leaves chains less straight, because a straight one would put a box in the way of an arrow */
  swept?: boolean
}

interface Level {
  blocks: Block[]
  links: Link[]
  /** The bar in it, if any */
  bar?: string
}

/** What is directly in a group: its own nodes, and the groups in it as one block each. */
function levelOf(doc: Doc, group: string | undefined, inner: Map<string, Pick<Layout, 'w' | 'h'>>, bars: Set<string>): Level {
  const own = Object.values(doc.nodes).filter((n) => n.group === group)
  const blocks = [...own.map((n) => ({ id: n.id, ...sizeOf(n) })), ...[...inner].map(([id, b]) => ({ id, w: b.w + GROUP.pad * 2, h: b.h + GROUP.head + GROUP.pad }))]
  const blockOf = (id: string) => {
    if (doc.nodes[id]?.group === group && doc.nodes[id]) return id
    for (let g = doc.nodes[id] ? doc.nodes[id].group : id; g; g = doc.groups[g]?.parent) if (inner.has(g)) return g
    return undefined
  }
  const links = Object.values(doc.edges).flatMap((e): Link[] => {
    const [from, to] = [blockOf(e.from), blockOf(e.to)]
    return from && to && from !== to ? [[from, to]] : []
  })
  return { blocks, links, bar: own.find((n) => bars.has(n.id))?.id }
}

/** Keeps the space between a bar and what it feeds free: whatever else starts there goes to the far side. */
function awayFromBar(links: Link[], bar: string): Link[] {
  const fed = new Set(links.filter(([from]) => from === bar).map(([, to]) => to))
  const touches = new Set(links.filter((l) => l.includes(bar)).flat())
  // Something that is only connected to what the bar feeds, whichever way its arrows point
  const starts = (id: string) => links.every(([from, to]) => to !== id || (fed.has(from) && links.some((l) => l[0] === id && l[1] === from)))
  return links.map(([from, to]): Link => (fed.has(to) && !touches.has(from) && starts(from) ? [to, from] : [from, to]))
}

/** A grid for blocks that no arrow connects */
function gridOf(blocks: Block[], columns: number, extra: number): Layout {
  const gap = STEP_Y - NODE_H + extra / 2
  const rows = Array.from({ length: Math.ceil(blocks.length / columns) }, (_, i) => blocks.slice(i * columns, (i + 1) * columns))
  const widths = Array.from({ length: columns }, (_, i) => Math.max(...rows.flatMap((row) => row[i]?.w ?? [])))
  const at = new Map<string, Point>()
  let y = 0
  for (const row of rows) {
    const h = Math.max(...row.map((b) => b.h))
    let x = 0
    row.forEach((b, i) => {
      at.set(b.id, { x: x + (widths[i]! - b.w) / 2, y: y + (h - b.h) / 2 })
      x += widths[i]! + gap
    })
    y += h + gap
  }
  return { at, w: widths.reduce((a, b) => a + b + gap, -gap), h: y - gap }
}

const biggest = (blocks: Block[]) => blocks.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a))

function asideOf({ blocks, links }: Level, extra: number, { mains, order, swept }: Plan, group?: string): Layout {
  const main = blocks.find((b) => b.id === mains?.get(group)) ?? biggest(blocks)
  const rest = blocks.filter((b) => b !== main)
  const side = stack(
    rest,
    links.filter((l) => !l.includes(main.id)),
    true,
    extra,
    order,
    swept,
  )
  const [h, x] = [Math.max(main.h, side.h), main.w + STEP_X - NODE_W + extra]
  const at = new Map([...side.at].map(([id, p]) => [id, { x: x + p.x, y: Math.round(p.y + (h - side.h) / 2) }]))
  return { at: at.set(main.id, { x: 0, y: Math.round((h - main.h) / 2) }), w: x + side.w, h }
}

function arrangeLevel(doc: Doc, level: Level, way: Way, extra: number, plan: Plan, group?: string): Layout {
  const { blocks, links, bar } = level
  if (typeof way === 'number') return gridOf(blocks, way, extra)
  if (way === 'aside') return asideOf(level, extra, plan, group)
  if (!bar || way !== 'down') return stack(blocks, links, way === 'down', extra, plan.order, plan.swept)
  const turned = awayFromBar(links, bar)
  const out = stack(blocks, turned, true, extra, plan.order, plan.swept)
  // What was named first belongs at the top, so the sources of the bar can end up below it.
  const rank = new Map(Object.keys(doc.nodes).map((id, i) => [id, i]))
  const first = (id: string) => (rank.has(id) ? rank.get(id)! : Math.min(...Object.values(doc.nodes).flatMap((n) => (isInside(doc, n, id) ? rank.get(n.id)! : []))))
  const moved = turned.flatMap(([, to], i) => (turned[i] === links[i] || turned[i]!.join() === links[i]!.join() ? [] : [first(to)]))
  const feeders = links.flatMap(([from, to]) => (to === bar ? [first(from)] : []))
  if (!moved.length || !feeders.length || Math.min(...moved) > Math.min(...feeders)) return out
  const heights = new Map(blocks.map((b) => [b.id, b.h]))
  return { ...out, at: new Map([...out.at].map(([id, p]) => [id, { x: p.x, y: out.h - p.y - heights.get(id)! }])) }
}

/** Draws a place once for each of its peers, next to each other across the flow. */
function sideBySide({ at, w, h }: Layout, places: Map<string, Spot>[], way: Way, extra: number): Layout {
  const gap = STEP_Y - NODE_H + extra / 2
  const [x, y] = way === 'right' ? [0, h + GROUP.head + GROUP.pad + gap] : [w + GROUP.pad * 2 + gap, 0]
  const all = places.flatMap((spots, i) =>
    [...spots].flatMap(([spot, { id, dx, dy }]) => {
      const p = at.get(spot)
      return p ? [[id, { x: p.x + dx + x * i, y: p.y + dy + y * i }] as const] : []
    }),
  )
  return { at: new Map(all), w: w + x * (places.length - 1), h: h + y * (places.length - 1) }
}

/** Lays out a whole diagram. */
export const layoutLayers = (doc: Doc, plan: Plan, extra: number): Layout => layoutGroup(peersOf(doc, plan.bars, plan.twins), plan, extra)

/** Lays out groups from the inside, turning each into one block that the outer level treats like a node. */
function layoutGroup(peers: Peers, plan: Plan, extra: number, group?: string): Layout {
  const { doc, rows } = peers
  const outer = plan.ways.get(group) ?? 'right'
  const inner = new Map(
    childrenOf(doc, group).map((id) => {
      const once = layoutGroup(peers, plan, extra, id)
      const places = rows.get(id)
      return [id, places ? sideBySide(once, places, outer, extra) : once] as const
    }),
  )
  const level = levelOf(doc, group, inner, plan.bars)
  const { blocks } = level
  if (!blocks.length) return { at: new Map(), w: 0, h: 0 }
  const way = outer
  if (way === 'aside' && plan.mains && !plan.mains.has(group)) plan.mains.set(group, biggest(blocks).id)
  const { at, w, h } = arrangeLevel(doc, level, way, extra, plan, group)
  if (plan.order && typeof way !== 'number') for (const b of blocks) if (!plan.order.has(b.id)) plan.order.set(b.id, way === 'right' ? at.get(b.id)!.y + b.h / 2 : at.get(b.id)!.x + b.w / 2)
  const out = new Map<string, Point>()
  for (const [id, p] of at) {
    const block = inner.get(id)
    if (block) for (const [child, q] of block.at) out.set(child, { x: p.x + GROUP.pad + q.x, y: p.y + GROUP.head + q.y })
    else out.set(id, p)
  }
  if (typeof way === 'number' || way === 'aside') return { at: out, w, h }
  // An outer node connected to a node inside a group lines up with that node, not with the middle of the group. If it connects to several, match the one that needs the smallest move.
  const [side, span] = way === 'down' ? (['x', 'w'] as const) : (['y', 'h'] as const)
  for (const n of Object.values(doc.nodes)) {
    if (n.group !== group) continue
    const partners = [...new Set(neighbours(doc, n.id).before.concat(neighbours(doc, n.id).after))]
    if (!partners.length || partners.some((id) => !out.has(id) || doc.nodes[id]!.group === group || [...rows.keys()].some((place) => isInside(doc, doc.nodes[id]!, place)))) continue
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

const childrenOf = (doc: Doc, group: string | undefined) =>
  Object.values(doc.groups)
    .filter((g) => g.parent === group && Object.values(doc.nodes).some((n) => isInside(doc, n, g.id)))
    .map((g) => g.id)

/** Decides the way of each group, so that the whole appears as large as possible on screen. In a draft the words are stand-ins, so a few that overlap do not count. */
export function planOf(real: Doc, bars: Set<string>, downOnly: boolean, draft = false): Plan {
  const peers = peersOf(real, bars, undefined, draft)
  const { doc, twins } = peers
  const keys = [undefined, ...Object.values(doc.groups).map((g) => g.id)]
  const all = (way: Way): Plan => ({ ways: new Map(keys.map((key) => [key, way])), bars, twins })
  const zoom = (plan: Plan) => {
    const { w, h } = layoutGroup(peers, plan, 0)
    return Math.min(1, SCREEN.w / w, SCREEN.h / h)
  }
  if (downOnly) return all('down')
  // Reading sideways is more familiar, so anything else has to make a real difference.
  const worth = 1.05
  // A bar needs the boxes it connects in rows above and below it.
  const fixed = new Set<string | undefined>()
  for (const bar of bars) {
    const home = doc.nodes[bar]!.group
    fixed.add(home)
    const { before, after } = neighbours(doc, bar)
    for (const id of [...before, ...after]) for (let g = doc.nodes[id] ? doc.nodes[id].group : id; g && g !== home; g = doc.groups[g]?.parent) if (doc.groups[g]?.parent === home) fixed.add(g)
  }
  const waysOf = (key: string | undefined): Way[] => {
    if (fixed.has(key)) return ['down']
    const { blocks, links } = levelOf(doc, key, new Map(childrenOf(doc, key).map((id) => [id, { w: 0, h: 0 }])), bars)
    if (blocks.length < 2) return ['right']
    if (!links.length) return ['right', 'down', ...Array.from({ length: blocks.length - 2 }, (_, i) => i + 2)]
    return blocks.length > 2 && blocks.some((b) => doc.groups[b.id]) ? ['right', 'down', 'aside'] : ['right', 'down']
  }
  const choices = new Map(keys.map((key) => [key, waysOf(key)]))
  /** Changes one group at a time for as long as the whole gets larger. */
  const climb = (plan: Plan): { plan: Plan; size: number } => {
    let size = zoom(plan)
    for (let round = 0, was = 0; round < 3 && size < 1 && size > was; round++) {
      was = size
      for (const [key, ways] of choices)
        for (const way of ways) {
          const next = { ways: new Map(plan.ways).set(key, way), bars, twins }
          const now = zoom(next)
          if (now > size * worth) [plan, size] = [next, now]
        }
    }
    return { plan, size }
  }
  const starts = (['right', 'down'] as const).flatMap((way) =>
    choices.get(undefined)!.map((top) => {
      const { ways } = all(way)
      for (const key of fixed) ways.set(key, 'down')
      return { ways: ways.set(undefined, top), bars, twins }
    }),
  )
  const largest = (found: { plan: Plan; size: number }[]) => found.reduce((a, b) => (b.size > a.size * worth ? b : a))
  // The same way for every group is easiest to follow.
  const same = starts.filter(({ ways }) => new Set(ways.values()).size === 1)
  // With a bar inside a single group, no start is the same everywhere.
  const even = largest((same.length ? same : starts).map((plan) => ({ plan, size: zoom(plan) })))
  const mixed = largest(starts.map(climb))
  if (mixed.size <= even.size * worth) return even.plan
  // Mixed ways make some arrows go around. It has to gain more in size than it loses in longer lines.
  const [plain, other] = [even, mixed].map(({ plan }) => withPositions(real, layoutGroup(peers, plan, 0).at)) as [Doc, Doc]
  return flaws(other) <= flaws(plain) + (draft ? 5 : 0) && tangle(other) / mixed.size < tangle(plain) / even.size ? mixed.plan : even.plan
}

/**
 * Adds nodes to a diagram touched by a person. Finds a free spot near the connected nodes that conflicts with no group.
 * A node inserted between two adjacent ones takes the place of the later one, which then gets a new place. Otherwise the arrow would run backwards.
 */
export function arrangeNear(doc: Doc, targets: string[]): Doc {
  const placed = new Set(Object.keys(doc.nodes).filter((id) => !targets.includes(id)))
  const steps = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]
  const queue = flowOrder(doc, targets)
  /** Displaced node → the node that took its place */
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
        // An arrow can also end at a group, which has no place in this order.
        .flatMap((n) => doc.nodes[n] ?? [])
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
    // A displaced node easily tangles with existing arrows, so compare several nearby spots.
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
