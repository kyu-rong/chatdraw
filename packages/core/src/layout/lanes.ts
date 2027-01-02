import { sizeOf } from '../geometry/geometry.ts'
import { NODE_H, NODE_W, type Doc, type Node } from '../model/model.ts'
import { templateOf } from '../model/templates.ts'
import { tangle } from '../routing/router.ts'
import { zoneTrack } from './columns.ts'
import { columnsOf, flowOrder, neighbours, type Link } from './flow.ts'
import { DOWN_GAP, LANE_STEP, LANE_W, STEP_X, STEP_Y, nearestFree, withPositions, type Layout, type Point } from './spacing.ts'

/** Structures whose zones are horizontal lanes (business processes) */

export function arrangeLanes(doc: Doc, targets: string[]): Doc {
  const zones = templateOf(doc.meta.template).zones.map((z) => z.id)
  const lane = (n: Node) => zones.indexOf(n.zone!)
  // along: the axis the flow moves on, across: the axis the lanes are stacked on
  const [along, across, step, laneStep] = doc.meta.down ? (['y', 'x', NODE_H + DOWN_GAP, LANE_W] as const) : (['x', 'y', STEP_X, LANE_STEP] as const)
  const placed = new Set(Object.keys(doc.nodes).filter((id) => !targets.includes(id)))
  for (const id of flowOrder(doc, targets)) {
    const node = doc.nodes[id]!
    const track = zoneTrack(doc, node.zone!, across, laneStep, placed)
    doc = track.doc
    const { before, after } = neighbours(doc, id)
    // A flow that crosses to the next lane stays at the same step, so the arrow is straight.
    const offset = (other: Node) => (Math.abs(lane(other) - lane(node)) === 1 ? 0 : step)
    const from = before.filter((n) => placed.has(n)).map((n) => doc.nodes[n]!)
    const to = after.filter((n) => placed.has(n)).map((n) => doc.nodes[n]!)
    const at = from.length ? Math.max(...from.map((n) => n[along] + offset(n))) : to.length ? Math.min(...to.map((n) => n[along] - offset(n))) : 0
    const want = doc.meta.down ? { x: track.at, y: at } : { x: at, y: track.at }
    const p = nearestFree(
      want,
      along,
      [...placed].map((n) => doc.nodes[n]!),
      true,
    )
    doc = withPositions(doc, new Map([[id, p]]))
    placed.add(id)
  }
  return doc
}

/** Nodes at the same step in a lane are stacked at a right angle to the flow. */
export function layoutLanes(doc: Doc, down: boolean): (extra: number) => Layout {
  const zones = templateOf(doc.meta.template).zones.map((z) => z.id)
  const nodes = Object.values(doc.nodes)
  const lane = (id: string) => zones.indexOf(doc.nodes[id]!.zone!)
  const links = Object.values(doc.edges).map((e): Link => [e.from, e.to])
  // If it continues to just one node in the next lane, keep the same step so the arrow is straight.
  const straight = ([from, to]: Link) => Math.abs(lane(from) - lane(to)) === 1 && links.filter((l) => l[0] === from && lane(l[1]) === lane(to)).length === 1
  const rank = columnsOf(
    nodes.map((n) => n.id),
    links,
    (l) => (straight(l) ? 0 : 1),
  )
  const first = Math.min(...rank.values())
  // The widths were made equal earlier.
  const { w } = sizeOf(nodes.find((n) => n.zone) ?? nodes[0]!)
  const steps = (extra: number) =>
    (down ? [NODE_H + DOWN_GAP + extra / 2, w + 32, w + LANE_W - NODE_W + extra] : [w + STEP_X - NODE_W + extra, STEP_Y, LANE_STEP + extra / 2]) as [number, number, number]
  const slot = new Map<string, number>()
  const peers = Map.groupBy(nodes, (n) => `${n.zone}:${rank.get(n.id)}`)
  for (const members of peers.values()) members.forEach((n, i) => slot.set(n.id, i))
  const depth = new Map(zones.map((zone) => [zone, Math.max(0, ...nodes.filter((n) => n.zone === zone).map((n) => slot.get(n.id)! + 1))]))

  const placeAll = (extra = 0) => {
    const [step, pile, laneStep] = steps(extra)
    const at = new Map<string, Point>()
    let across = 0
    for (const zone of zones) {
      if (!depth.get(zone)) continue
      for (const n of nodes) {
        if (n.zone !== zone) continue
        const [a, b] = [(rank.get(n.id)! - first) * step, across + slot.get(n.id)! * pile]
        at.set(n.id, down ? { x: b, y: a } : { x: a, y: b })
      }
      across += (depth.get(zone)! - 1) * pile + laneStep
    }
    return at
  }
  // Swaps places within a lane to find the order with the least tangled arrows.
  // ponytail: tries every place, so large diagrams skip this. If they need it, recompute only the arrows that changed.
  let best = nodes.length <= 24 ? tangle(withPositions(doc, placeAll())) : 0
  for (let pass = 0; best && pass < 2; pass++) {
    for (const n of nodes) {
      for (let to = 0; to < depth.get(n.zone!)!; to++) {
        const from = slot.get(n.id)!
        if (from === to) continue
        const other = peers.get(`${n.zone}:${rank.get(n.id)}`)!.find((m) => slot.get(m.id) === to)
        slot.set(n.id, to)
        if (other) slot.set(other.id, from)
        const next = tangle(withPositions(doc, placeAll()))
        if (next < best) best = next
        else {
          slot.set(n.id, from)
          if (other) slot.set(other.id, to)
        }
      }
    }
  }
  return (extra) => {
    const at = placeAll(extra)
    return { at, w: Math.max(...[...at.values()].map((p) => p.x)) + w, h: Math.max(...[...at.values()].map((p) => p.y)) + NODE_H }
  }
}
