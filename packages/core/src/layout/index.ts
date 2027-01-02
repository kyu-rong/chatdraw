import { apart, around, groupBoxes, isInside } from '../geometry/boxes.ts'
import { autoSized, widthFor } from '../geometry/fit.ts'
import { baseOf, boxOf, sizeOf } from '../geometry/geometry.ts'
import { NODE_H, type Doc, type Edge, type Node, type Scale } from '../model/model.ts'
import { merge, sectionOf, sectionsOf, slice, type SectionKey } from '../model/sections.ts'
import { templateOf } from '../model/templates.ts'
import { flaws, tangle } from '../routing/router.ts'
import { arrangeColumns, spreadColumns } from './columns.ts'
import { arrangeFree, onlyMembers, openUp, partGroups, type Cell } from './free.ts'
import { arrangeLanes, layoutLanes } from './lanes.ts'
import { arrangeNear, layoutLayers, planOf, type Plan } from './layers.ts'
import { settle } from './sections.ts'
import { joinSequence, layoutSequence } from './sequence.ts'
import { joinFigures, layoutSets, placeInSets } from './sets.ts'
import { clearGroups, rescale, unscaled } from './scale.ts'
import { DOWN_GAP, LANE_STEP, MARGIN, SCREEN, roomiest, sized, withPositions, withWidth, type Layout } from './spacing.ts'

export { besideOf, type Cell, type Side } from './free.ts'

export { nearestFree } from './spacing.ts'

/** The entry point of layout. It picks the method that fits the structure. Each method is computed in another file of this folder. */

export interface Request {
  /** Nodes that need a position */
  ids: string[]
  cells: Record<string, Cell>
  /** Nodes whose text changed, so their width has to be decided again */
  rewritten: string[]
  /** Nodes that become larger or go back to the usual size */
  resized: Map<string, Scale | undefined>
  /** Sections to lay out again because their connections or contents changed */
  rewired: Set<SectionKey>
  /** Sections to lay out again even where a person placed things */
  tidied: Set<SectionKey>
  /** Which side to put a new section on */
  sides: Record<string, 'right' | 'below'>
  /** The directions chosen for the outline of this drawing */
  chosen?: Chosen
}

/**
 * Which way each section flows. An outline fills it in, and the drawing made from that outline follows it.
 * Names and labels change sizes, so without it the finished drawing could turn another way.
 */
export type Chosen = Map<SectionKey, Choice>

/** Lays out each section on its own, then places the sections without overlap. before is the document before the commands ran. */
export function arrange(doc: Doc, before: Doc, { ids, cells, rewritten, resized, rewired, tidied, sides, chosen }: Request): Doc {
  const touched = new Set<SectionKey>(rewired)
  for (const id of [...ids, ...rewritten, ...resized.keys()]) if (doc.nodes[id]) touched.add(sectionOf(doc, doc.nodes[id]))
  if (!touched.size) return doc
  for (const key of touched) {
    if (key && !doc.groups[key]) continue
    const mine = (id: string) => doc.nodes[id] && sectionOf(doc, doc.nodes[id]) === key
    const all = slice(doc, key)
    const part = withoutOutlines(all)
    const larger = new Map([...resized].filter(([id]) => mine(id)))
    const done = arrangePart(part, ids.filter(mine), cells, rewired.has(key), rewritten.filter(mine), larger, tidied.has(key), kept(chosen, key))
    doc = merge(doc, key, { ...done, edges: all.edges, groups: all.groups })
  }
  return sectionsOf(doc).length ? settle(doc, before, touched, sides) : doc
}

/** An outline takes no place of its own and never moves anything. For the layout, an arrow to it goes to each box in it. */
function withoutOutlines(doc: Doc): Doc {
  const { edges, groups } = doc
  if (!Object.values(groups).some((g) => g.around)) return doc
  const ends = (id: string) => groups[id]?.around ?? [id]
  const all = Object.values(edges).flatMap((e) =>
    groups[e.from]?.around || groups[e.to]?.around ? ends(e.from).flatMap((from) => ends(e.to).map((to): Edge => ({ ...e, id: `${e.id} ${from} ${to}`, from, to }))) : [e],
  )
  return {
    ...doc,
    edges: Object.fromEntries(all.filter((e) => e.from !== e.to || edges[e.id]).map((e) => [e.id, e])),
    groups: Object.fromEntries(Object.entries(groups).filter(([, g]) => !g.around)),
  }
}

interface Choice {
  /** It is being made for an outline. */
  draft?: boolean
  plan?: Plan
  down?: boolean
}
const kept = (chosen: Chosen | undefined, key: SectionKey): Choice => {
  const choice = chosen?.get(key) ?? { draft: Boolean(chosen) }
  chosen?.set(key, choice)
  return choice
}

/** Whether no person has touched the section, so that all of it can be laid out again */
const untouched = (doc: Doc) =>
  templateOf(doc.meta.template).flow !== 'free' &&
  Object.values(doc.nodes).every((n) => !n.pinned) &&
  Object.values(doc.zones).every((z) => z.x === undefined) &&
  Object.values(doc.groups).every((g) => !g.box)

/** Lays out boxes in the usual size, then lets those that stand out grow. */
function arrangePart(doc: Doc, ids: string[], cells: Record<string, Cell>, rewired: boolean, rewritten: string[], resized: Map<string, Scale | undefined>, tidy: boolean, choice: Choice): Doc {
  const scales = new Map(resized)
  const afresh = tidy || (untouched(doc) && (ids.length > 0 || rewired))
  const near = new Set(Object.values(doc.edges).flatMap((e) => (ids.includes(e.from) ? [e.to] : ids.includes(e.to) ? [e.from] : [])))
  for (const n of Object.values(doc.nodes)) if (n.scale && !scales.has(n.id) && (afresh || (!n.pinned && (ids.includes(n.id) || (n.scale === 'wide' && near.has(n.id)))))) scales.set(n.id, n.scale)
  if (!scales.size) return layOut(doc, ids, cells, rewired, rewritten, tidy, choice)
  const plain = { ...doc, nodes: { ...doc.nodes } }
  for (const id of scales.keys()) if (afresh || ids.includes(id)) plain.nodes[id] = unscaled(doc.nodes[id]!)
  // Columns continue from where the boxes are, so what already moved aside for a large box would move again.
  if (afresh && templateOf(doc.meta.template).flow === 'columns') ids = Object.keys(doc.nodes)
  // Bars go last, because they are measured against the final place of the others.
  const order = [...scales].sort(([, a], [, b]) => Number(a === 'wide') - Number(b === 'wide'))
  const laid = layOut(plain, ids, cells, rewired, rewritten, tidy, choice, new Set(order.flatMap(([id, scale]) => (scale === 'wide' ? [id] : []))))
  const grown = order.reduce((d, [id, scale]) => rescale(d, id, scale), laid)
  if (!afresh || templateOf(doc.meta.template).flow !== 'lanes') return grown
  // What is outside the lanes keeps its own distances. If a large box spread it, it would spread more with every tidying.
  return withPositions(grown, new Map(Object.values(laid.nodes).flatMap((n) => (n.zone ? [] : [[n.id, { x: n.x, y: n.y }] as const]))))
}

/**
 * Places ids within one section. Other nodes are pushed only as far as a new zone needs,
 * and pinned nodes never move under any circumstances.
 */
function layOut(doc: Doc, ids: string[], cells: Record<string, Cell>, rewired: boolean, rewritten: string[], tidy: boolean, choice: Choice, bars = new Set<string>()): Doc {
  let targets = ids.filter((id) => doc.nodes[id] && !doc.nodes[id]!.pinned)
  const { flow: usual } = templateOf(doc.meta.template)
  // Without cells to go by, a free drawing is tidied along its arrows.
  const flow = tidy && usual === 'free' ? 'layers' : usual
  if (flow === 'sets' && (targets.length || rewired)) doc = joinFigures(doc)
  if (flow !== 'sets' && tidy && Object.values(doc.nodes).some(inFigure)) return aroundFigures(doc, (rest) => layOut(rest, ids, cells, rewired, rewritten, tidy, choice, bars))
  // If no person has touched it, lay out everything again for the most readable result. After that, only find places for the new nodes.
  if (Object.keys(doc.nodes).length && (tidy || ((targets.length || rewired) && untouched(doc)))) {
    if (flow === 'sets') return layoutSets(doc)
    if (flow === 'sequence') return layoutSequence(doc)
    if (flow === 'columns') return spreadColumns(arrangeColumns(doc, targets))
    const ready = sized(doc, flow === 'lanes')
    if (flow !== 'layers') return bestDirection(ready, choice)
    const { ways, mains, order, twins } = (choice.plan ??= { mains: new Map(), order: new Map(), ...planOf(ready, bars, Boolean(templateOf(doc.meta.template).down), choice.draft) })
    const plan = { ways, mains, order, bars, twins }
    const turned = flowing(ready, plan.ways.get(undefined) === 'down')
    // A straight chain can put a box in the way of an arrow that skips it, or make an arrow that goes back cross others.
    const laid = (swept: boolean) => roomiest((extra) => withPositions(turned, layoutLayers(turned, { ...plan, swept }, extra).at))
    const best = laid(Boolean(choice.plan.swept))
    if (choice.plan.swept !== undefined) return best
    const other = laid(true)
    choice.plan.swept = (flaws(other) - flaws(best) || tangle(other) - tangle(best)) < 0
    return choice.plan.swept ? other : best
  }
  if (flow === 'sets') return placeInSets(doc, targets)
  ;({ doc, targets } = fillAreas(doc, targets, cells))
  // Positions are found with the default width. Once placed, a box widens to both sides from there.
  const bare = { ...doc, nodes: { ...doc.nodes } }
  for (const id of targets) bare.nodes[id] = withWidth(doc.nodes[id]!, baseOf(doc.nodes[id]!).w)
  if (flow === 'sequence') return [...new Set([...targets, ...rewritten])].reduce(widen, joinSequence(doc, targets))
  const placed = targets.length ? place(bare, targets, cells) : doc
  const wide = [...new Set([...targets, ...rewritten])].reduce(widen, placed)
  if (!targets.length && !rewired) return beside(wide, targets)
  if (flow === 'layers') return beside(onlyMembers(wide), targets)
  return beside(flow === 'free' ? clearGroups(onlyMembers(partGroups(openUp(wide)))) : wide, targets)
}

const inFigure = (n: Node) => Boolean(n.set || n.in?.length)

/** Tidies a Venn diagram that shares its section with other boxes. Its circles and items belong together, so they are laid out as one and go below the rest. */
function aroundFigures(doc: Doc, layRest: (rest: Doc) => Doc): Doc {
  const only = (keep: (n: Node) => boolean): Doc => {
    const nodes = Object.fromEntries(Object.entries(doc.nodes).filter(([, n]) => keep(n)))
    return { ...doc, nodes, edges: Object.fromEntries(Object.entries(doc.edges).filter(([, e]) => [e.from, e.to].every((id) => nodes[id] || doc.groups[id]))) }
  }
  const [rest, figures] = [layRest(only((n) => !inFigure(n))), layoutSets(joinFigures(only(inFigure)))]
  const boxes = (d: Doc) => [...Object.values(d.nodes).map(boxOf), ...groupBoxes(d).values()]
  const [above, below] = [boxes(rest), boxes(figures)]
  const by = above.length
    ? { x: Math.min(...above.map((b) => b.x)) - Math.min(...below.map((b) => b.x)), y: Math.max(...above.map((b) => b.y + b.h)) + DOWN_GAP - Math.min(...below.map((b) => b.y)) }
    : { x: 0, y: 0 }
  const moved = withPositions(figures, new Map(Object.values(figures.nodes).map((n) => [n.id, { x: Math.round(n.x + by.x), y: Math.round(n.y + by.y) }])))
  return { ...doc, nodes: { ...doc.nodes, ...rest.nodes, ...moved.nodes } }
}

/** The innermost area drawn by a person around a node */
const areaOf = (doc: Doc, id: string) => {
  for (let g = doc.nodes[id]!.group; g; g = doc.groups[g]?.parent) if (doc.groups[g]?.box) return g
  return undefined
}

/** Lays out what goes into each area that is still empty in the middle of it. Returns the nodes that are left to place. */
function fillAreas(doc: Doc, targets: string[], cells: Record<string, Cell>): { doc: Doc; targets: string[] } {
  for (const area of Object.values(doc.groups)) {
    const mine = targets.filter((id) => areaOf(doc, id) === area.id)
    if (!area.box || !mine.length || Object.keys(doc.nodes).some((id) => areaOf(doc, id) === area.id && !mine.includes(id))) continue
    const nodes = Object.fromEntries(mine.map((id) => [id, doc.nodes[id]!]))
    const edges = Object.fromEntries(Object.entries(doc.edges).filter(([, e]) => nodes[e.from] && nodes[e.to]))
    const groups = Object.fromEntries(Object.entries(doc.groups).map(([id, { box: _box, ...g }]) => [id, g]))
    const part = layOut({ ...doc, nodes, edges, groups, zones: {} }, mine, cells, false, [], false, {})
    const now = groupBoxes(part).get(area.id)!
    const by = { x: Math.round(area.box.x + (area.box.w - now.w) / 2 - now.x), y: Math.round(area.box.y + (area.box.h - now.h) / 2 - now.y) }
    doc = withPositions(doc, new Map(Object.values(part.nodes).map((n) => [n.id, { x: n.x + by.x, y: n.y + by.y }])))
    targets = targets.filter((id) => !mine.includes(id))
  }
  return { doc, targets }
}

/** Moves what was just placed out of areas drawn by a person that it does not belong to. */
function beside(doc: Doc, targets: string[]): Doc {
  const areas = [...groupBoxes(doc)].filter(([id]) => doc.groups[id]!.box)
  const outside = targets.filter((id) => !areaOf(doc, id))
  if (!outside.length || !outside.some((id) => areas.some(([, b]) => !apart(boxOf(doc.nodes[id]!), b)))) return doc
  const by = Math.max(...areas.map(([, b]) => b.x + b.w)) + MARGIN * 2 - Math.min(...outside.map((id) => boxOf(doc.nodes[id]!).x))
  return withPositions(doc, new Map(outside.map((id) => [id, { x: doc.nodes[id]!.x + by, y: doc.nodes[id]!.y }])))
}

/** Changes the width in place only if the box would not touch a neighbor or someone else's group. */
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

/** Records which way the diagram flows, for what is added later. */
const flowing = (doc: Doc, down: boolean): Doc => {
  const { down: was = false, ...meta } = doc.meta
  return was === down ? doc : { ...doc, meta: down ? { ...meta, down } : meta }
}

/** Tries lanes both rightward and downward, and uses the one that appears larger on screen. */
function bestDirection(doc: Doc, choice: Choice): Doc {
  const laned = onlyLaned(doc)
  const [right, below] = [layoutLanes(laned, false), layoutLanes(laned, true)]
  const zoom = (size: Layout) => Math.min(1, SCREEN.w / size.w, SCREEN.h / size.h)
  // Reading sideways is more familiar, so flow downward only when it makes a real difference.
  const down = templateOf(doc.meta.template).down ?? choice.down ?? zoom(below(0)) > zoom(right(0)) * 1.05
  choice.down = down
  const turned = flowing(doc, down)
  return roomiest((extra) => looseBelow(withPositions(turned, (down ? below : right)(extra).at)))
}

/** Without the boxes that are in no lane. They move below the lanes later, so where they are now must not matter. */
function onlyLaned(doc: Doc): Doc {
  const nodes = Object.fromEntries(Object.entries(doc.nodes).filter(([, n]) => n.zone))
  const loose = (id: string) => Boolean(doc.nodes[id] && !nodes[id])
  if (!Object.keys(nodes).length) return doc
  return { ...doc, nodes, edges: Object.fromEntries(Object.entries(doc.edges).filter(([, e]) => !loose(e.from) && !loose(e.to))) }
}

/** Moves the boxes that are in no lane below the lanes, all together. They would be in the way where they were. */
function looseBelow(doc: Doc): Doc {
  const [loose, laned] = [Object.values(doc.nodes).filter((n) => !n.zone), Object.values(doc.nodes).filter((n) => n.zone)]
  if (!loose.length || !laned.length) return doc
  const [from, lanes] = [around(loose.map(boxOf)), around(laned.map(boxOf))]
  const by = { x: Math.round(lanes.x - from.x), y: Math.round(lanes.y + lanes.h + LANE_STEP - NODE_H - from.y) }
  return withPositions(doc, new Map(loose.map((n) => [n.id, { x: n.x + by.x, y: n.y + by.y }])))
}
