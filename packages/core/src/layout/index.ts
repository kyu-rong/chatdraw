import { apart, groupBoxes, isInside } from '../geometry/boxes.ts'
import { autoSized, widthFor } from '../geometry/fit.ts'
import { baseOf, boxOf, sizeOf } from '../geometry/geometry.ts'
import type { Doc, Node, Scale } from '../model/model.ts'
import { merge, sectionOf, sectionsOf, slice, type SectionKey } from '../model/sections.ts'
import { templateOf } from '../model/templates.ts'
import { arrangeColumns, spreadColumns } from './columns.ts'
import { arrangeFree, openUp, type Cell } from './free.ts'
import { arrangeLanes, layoutLanes } from './lanes.ts'
import { arrangeNear, layoutGroup, planOf } from './layers.ts'
import { settle } from './sections.ts'
import { joinSequence, layoutSequence } from './sequence.ts'
import { joinFigures, layoutSets, placeInSets } from './sets.ts'
import { clearGroups, rescale, unscaled } from './scale.ts'
import { MARGIN, SCREEN, STEP_X, STEP_Y, nearestFree, roomiest, sized, withPositions, withWidth, type Layout, type Point } from './spacing.ts'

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
  /** More is about to come, so what is already there stays in place and new nodes take a free spot. */
  unfinished?: boolean
}

/** Lays out each section on its own, then places the sections without overlap. before is the document before the commands ran. */
export function arrange(doc: Doc, before: Doc, { ids, cells, rewritten, resized, rewired, tidied, sides, unfinished }: Request): Doc {
  const touched = new Set<SectionKey>(rewired)
  for (const id of [...ids, ...rewritten, ...resized.keys()]) if (doc.nodes[id]) touched.add(sectionOf(doc, doc.nodes[id]))
  if (!touched.size) return doc
  for (const key of touched) {
    if (key && !doc.groups[key]) continue
    const mine = (id: string) => doc.nodes[id] && sectionOf(doc, doc.nodes[id]) === key
    const part = slice(doc, key)
    const larger = new Map([...resized].filter(([id]) => mine(id)))
    doc = merge(
      doc,
      key,
      unfinished
        ? squeezeIn(
            part,
            ids.filter((id) => mine(id) && !before.nodes[id]),
            cells,
          )
        : arrangePart(part, ids.filter(mine), cells, rewired.has(key), rewritten.filter(mine), larger, tidied.has(key)),
    )
  }
  return sectionsOf(doc).length ? settle(doc, before, touched, sides) : doc
}

/** Finds places for new nodes only. The rest does not move, even where that leaves the drawing less tidy for now. */
function squeezeIn(doc: Doc, targets: string[], cells: Record<string, Cell>): Doc {
  if (!targets.length) return doc
  const settled = Object.values(doc.nodes).filter((n) => !targets.includes(n.id))
  const { flow } = templateOf(doc.meta.template)
  let next = doc
  if (flow === 'sets') next = placeInSets(joinFigures(doc), targets)
  else if (flow === 'sequence') next = joinSequence(doc, targets)
  else if (flow === 'columns' || flow === 'lanes') next = place(doc, targets, cells)
  // Boxes arrive before their arrows, so most have nothing to be near yet. Those line up in rows, like words.
  else
    for (const id of targets) {
      const { group } = doc.nodes[id]!
      if (cells[id]) next = arrangeFree(next, [id], cells)
      else next = settled.some((n) => group && n.group === group) ? arrangeNear(next, [id]) : withPositions(next, new Map([[id, afterLast(settled)]]))
    }
  // The usual methods may push others aside. Here the new node gives way instead.
  for (const id of targets) {
    const node = next.nodes[id]!
    settled.push({ ...node, ...nearestFree(node, 'y', settled) })
  }
  return withPositions(doc, new Map(settled.map((n) => [n.id, { x: n.x, y: n.y }])))
}

/** The spot to the right of the last box in the bottom row, or the start of a new row */
function afterLast(nodes: Node[]): Point {
  if (!nodes.length) return { x: 0, y: 0 }
  const left = Math.min(...nodes.map((n) => n.x))
  const right = Math.max(left + STEP_X * 3, ...nodes.map((n) => n.x))
  const bottom = Math.max(...nodes.map((n) => n.y))
  const x = Math.max(...nodes.filter((n) => n.y > bottom - STEP_Y).map((n) => n.x)) + STEP_X
  // Leaves room for the title of a group.
  return x <= right + 1 ? { x, y: bottom } : { x: left, y: bottom + STEP_Y * 1.5 }
}

/** Whether no person has touched the section, so that all of it can be laid out again */
const untouched = (doc: Doc) => templateOf(doc.meta.template).flow !== 'free' && Object.values(doc.nodes).every((n) => !n.pinned) && Object.values(doc.zones).every((z) => z.x === undefined)

/** Lays out boxes in the usual size, then lets those that stand out grow. */
function arrangePart(doc: Doc, ids: string[], cells: Record<string, Cell>, rewired: boolean, rewritten: string[], resized: Map<string, Scale | undefined>, tidy: boolean): Doc {
  const scales = new Map(resized)
  const afresh = tidy || (untouched(doc) && (ids.length > 0 || rewired))
  const near = new Set(Object.values(doc.edges).flatMap((e) => (ids.includes(e.from) ? [e.to] : ids.includes(e.to) ? [e.from] : [])))
  for (const n of Object.values(doc.nodes)) if (n.scale && !scales.has(n.id) && (afresh || (!n.pinned && (ids.includes(n.id) || (n.scale === 'wide' && near.has(n.id)))))) scales.set(n.id, n.scale)
  if (!scales.size) return layOut(doc, ids, cells, rewired, rewritten, tidy)
  const plain = { ...doc, nodes: { ...doc.nodes } }
  for (const id of scales.keys()) if (afresh || ids.includes(id)) plain.nodes[id] = unscaled(doc.nodes[id]!)
  // Bars go last, because they are measured against the final place of the others.
  const order = [...scales].sort(([, a], [, b]) => Number(a === 'wide') - Number(b === 'wide'))
  return order.reduce((d, [id, scale]) => rescale(d, id, scale), layOut(plain, ids, cells, rewired, rewritten, tidy, new Set(order.flatMap(([id, scale]) => (scale === 'wide' ? [id] : [])))))
}

/**
 * Places ids within one section. Other nodes are pushed only as far as a new zone needs,
 * and pinned nodes never move under any circumstances.
 */
function layOut(doc: Doc, ids: string[], cells: Record<string, Cell>, rewired: boolean, rewritten: string[], tidy: boolean, bars = new Set<string>()): Doc {
  const targets = ids.filter((id) => doc.nodes[id] && !doc.nodes[id]!.pinned)
  const { flow: usual } = templateOf(doc.meta.template)
  // Without cells to go by, a free drawing is tidied along its arrows.
  const flow = tidy && usual === 'free' ? 'layers' : usual
  if (flow === 'sets' && (targets.length || rewired)) doc = joinFigures(doc)
  // If no person has touched it, lay out everything again for the most readable result. After that, only find places for the new nodes.
  if (Object.keys(doc.nodes).length && (tidy || ((targets.length || rewired) && untouched(doc)))) {
    if (flow === 'sets') return layoutSets(doc)
    if (flow === 'sequence') return layoutSequence(doc)
    if (flow === 'columns') return spreadColumns(arrangeColumns(doc, targets))
    const ready = sized(doc, flow === 'lanes')
    if (flow !== 'layers') return bestDirection(ready)
    const plan = planOf(ready, bars, Boolean(templateOf(doc.meta.template).down))
    const turned = flowing(ready, plan.ways.get(undefined) === 'down')
    return roomiest((extra) => withPositions(turned, layoutGroup(turned, plan, extra).at))
  }
  if (flow === 'sets') return placeInSets(doc, targets)
  // Positions are found with the default width. Once placed, a box widens to both sides from there.
  const bare = { ...doc, nodes: { ...doc.nodes } }
  for (const id of targets) bare.nodes[id] = withWidth(doc.nodes[id]!, baseOf(doc.nodes[id]!).w)
  if (flow === 'sequence') return [...new Set([...targets, ...rewritten])].reduce(widen, joinSequence(doc, targets))
  const placed = targets.length ? place(bare, targets, cells) : doc
  const wide = [...new Set([...targets, ...rewritten])].reduce(widen, placed)
  return flow === 'free' && (targets.length || rewired) ? clearGroups(openUp(wide)) : wide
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
function bestDirection(doc: Doc): Doc {
  const [right, below] = [layoutLanes(doc, false), layoutLanes(doc, true)]
  const zoom = (size: Layout) => Math.min(1, SCREEN.w / size.w, SCREEN.h / size.h)
  // Reading sideways is more familiar, so flow downward only when it makes a real difference.
  const down = templateOf(doc.meta.template).down ?? zoom(below(0)) > zoom(right(0)) * 1.05
  const turned = flowing(doc, down)
  return roomiest((extra) => withPositions(turned, (down ? below : right)(extra).at))
}
