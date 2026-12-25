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

/** 배치의 입구. 구조에 맞는 방식을 고른다. 방식마다의 계산은 이 폴더의 다른 파일에 있다. */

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
  const wide = [...new Set([...targets, ...rewritten])].reduce(widen, placed)
  return flow === 'free' && (targets.length || rewired) ? openUp(wide) : wide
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
