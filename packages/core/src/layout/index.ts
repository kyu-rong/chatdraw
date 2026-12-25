import { apart, groupBoxes, isInside } from '../geometry/boxes.ts'
import { autoSized, widthFor } from '../geometry/fit.ts'
import { baseOf, boxOf, sizeOf } from '../geometry/geometry.ts'
import { type Doc } from '../model/model.ts'
import { merge, sectionOf, sectionsOf, slice, type SectionKey } from '../model/sections.ts'
import { templateOf } from '../model/templates.ts'
import { arrangeColumns, spreadColumns } from './columns.ts'
import { arrangeFree, openUp, type Cell } from './free.ts'
import { arrangeLanes, layoutLanes } from './lanes.ts'
import { arrangeNear, layoutGroup } from './layers.ts'
import { settle } from './sections.ts'
import { joinSequence, layoutSequence } from './sequence.ts'
import { joinFigures, layoutSets, placeInSets } from './sets.ts'
import { MARGIN, SCREEN, roomiest, sized, withPositions, withWidth, type Layout } from './spacing.ts'

export { besideOf, type Cell, type Side } from './free.ts'

export { nearestFree } from './spacing.ts'

/** The entry point of layout. It picks the method that fits the structure. Each method is computed in another file of this folder. */

export interface Request {
  /** Nodes that need a position */
  ids: string[]
  cells: Record<string, Cell>
  /** Nodes whose text changed, so their width has to be decided again */
  rewritten: string[]
  /** Sections to lay out again because their connections or contents changed */
  rewired: Set<SectionKey>
  /** Which side to put a new section on */
  sides: Record<string, 'right' | 'below'>
}

/** Lays out each section on its own, then places the sections without overlap. before is the document before the commands ran. */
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

/**
 * Places ids within one section. Other nodes are pushed only as far as a new zone needs,
 * and pinned nodes never move under any circumstances.
 */
function arrangePart(doc: Doc, ids: string[], cells: Record<string, Cell>, rewired: boolean, rewritten: string[]): Doc {
  const targets = ids.filter((id) => doc.nodes[id] && !doc.nodes[id]!.pinned)
  const { flow } = templateOf(doc.meta.template)
  if (flow === 'sets' && (targets.length || rewired)) doc = joinFigures(doc)
  // If no person has touched it, lay out everything again for the most readable result. After that, only find places for the new nodes.
  if (flow !== 'free' && Object.keys(doc.nodes).length && (targets.length || rewired) && Object.values(doc.nodes).every((n) => !n.pinned) && Object.values(doc.zones).every((z) => z.x === undefined)) {
    if (flow === 'sets') return layoutSets(doc)
    if (flow === 'sequence') return layoutSequence(doc)
    if (flow === 'columns') return spreadColumns(arrangeColumns(doc, targets))
    return bestDirection(sized(doc, flow === 'lanes'), flow === 'layers' ? layoutGroups : layoutLanes)
  }
  if (flow === 'sets') return placeInSets(doc, targets)
  // Positions are found with the default width. Once placed, a box widens to both sides from there.
  const bare = { ...doc, nodes: { ...doc.nodes } }
  for (const id of targets) bare.nodes[id] = withWidth(doc.nodes[id]!, baseOf(doc.nodes[id]!).w)
  if (flow === 'sequence') return [...new Set([...targets, ...rewritten])].reduce(widen, joinSequence(doc, targets))
  const placed = targets.length ? place(bare, targets, cells) : doc
  const wide = [...new Set([...targets, ...rewritten])].reduce(widen, placed)
  return flow === 'free' && (targets.length || rewired) ? openUp(wide) : wide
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

/** Given a direction, returns a function that computes positions for a given amount of extra space. */
type Planner = (doc: Doc, down: boolean) => (extra: number) => Layout

const layoutGroups: Planner = (doc, down) => (extra) => layoutGroup(doc, down, extra)

/** Tries both a rightward and a downward layout, and uses the one that appears larger on screen. */
function bestDirection(doc: Doc, plan: Planner): Doc {
  const [right, below] = [plan(doc, false), plan(doc, true)]
  const zoom = (size: Layout) => Math.min(1, SCREEN.w / size.w, SCREEN.h / size.h)
  // Reading sideways is more familiar, so flow downward only when it makes a real difference.
  const down = templateOf(doc.meta.template).down ?? zoom(below(0)) > zoom(right(0)) * 1.05
  const { down: was = false, ...meta } = doc.meta
  const turned = was === down ? doc : { ...doc, meta: down ? { ...meta, down } : meta }
  return roomiest((extra) => withPositions(turned, (down ? below : right)(extra).at))
}
