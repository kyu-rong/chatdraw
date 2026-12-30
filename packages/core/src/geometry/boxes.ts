import type { Doc, Group, Node } from '../model/model.ts'
import { sectionsOf, slice, zoneKey } from '../model/sections.ts'
import { templateOf } from '../model/templates.ts'
import { widest } from '../model/themes.ts'
import { boxOf, type Box } from './geometry.ts'
import { sequenceBoxes } from './messages.ts'
import { textWidth } from './text.ts'

/** Borders of groups and zones. Layout, routing and rendering all use this calculation, so it depends on none of them. */

/** The space between a group's border and its contents. head is the space above, where the title goes. */
export const GROUP = { pad: 24, head: 40 }

export const headOf = (group: Group) => GROUP.head + (group.note ? 20 : 0)

const ZONE_PAD = 28

const ZONE_HEAD = 30

export const apart = (a: Box, b: Box) => a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h

export const around = (boxes: Box[]): Box => {
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))]
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }
}

export const isInside = (doc: Doc, node: Node, group: string) => {
  for (let g = node.group; g; g = doc.groups[g]?.parent) if (g === group) return true
  return false
}

/** Computes group borders from the nodes inside and the areas drawn by a person. Outer groups come first. */
export function groupBoxes(doc: Doc): Map<string, Box> {
  const out = new Map<string, Box>()
  const visit = (group?: string): Box[] => {
    const own = Object.values(doc.nodes)
      .filter((n) => n.group === group)
      .map((n): Box => boxOf(n))
    for (const g of Object.values(doc.groups)) {
      if (g.parent !== group) continue
      // The card that stands for a folded group takes exactly the place the group had.
      const card = doc.nodes[g.id]
      if (card) {
        out.set(g.id, boxOf(card))
        own.push(boxOf(card))
        continue
      }
      const slot = { x: 0, y: 0, w: 0, h: 0 }
      out.set(g.id, slot)
      const inside = visit(g.id)
      if (g.template) {
        const part = slice(doc, g.id)
        inside.push(...zoneBoxes(part).values(), ...sequenceBoxes(part))
      }
      if (!inside.length && !g.box) {
        out.delete(g.id)
        continue
      }
      const parts = g.box ? [g.box] : []
      if (inside.length) {
        const { x, y, w, h } = around(inside)
        parts.push({ x: x - GROUP.pad, y: y - headOf(g), w: w + GROUP.pad * 2, h: h + headOf(g) + GROUP.pad })
      }
      Object.assign(slot, around(parts))
      own.push(slot)
    }
    return own
  }
  if (Object.keys(doc.groups).length) visit()
  return out
}

/** Where the titles of open groups are, in the theme with the widest text. */
export function titleBoxes(doc: Doc): Map<string, Box> {
  const out = new Map<string, Box>()
  for (const [id, { x, y, w }] of groupBoxes(doc)) {
    const { label, icon, note } = doc.groups[id]!
    if (doc.nodes[id] || !label) continue
    const wide = Math.max(textWidth(label, 13), note ? textWidth(note, 13) : 0) * widest.font.scale * widest.font.advance
    out.set(id, { x: x + 14, y: y + 10, w: Math.min(w - 28, wide + (icon ? 26 : 0)), h: note ? 36 : 18 })
  }
  return out
}

/** Room between an outline and its boxes. It fits below the title of a group, and beside where the title starts. */
const OUTLINE = { x: 16, y: 10 }

/**
 * The outlines around boxes of different groups. Each is one box, or one for every member if something else would be inside,
 * because an outline must not claim what does not belong to it.
 */
export function outlineBoxes(doc: Doc): Map<string, Box[]> {
  const out = new Map<string, Box[]>()
  if (!Object.values(doc.groups).some((g) => g.around)) return out
  const groups = [...groupBoxes(doc)]
  const wider = ({ x, y, w, h }: Box): Box => ({ x: x - OUTLINE.x, y: y - OUTLINE.y, w: w + OUTLINE.x * 2, h: h + OUTLINE.y * 2 })
  for (const { id, around: members } of Object.values(doc.groups)) {
    const boxes = (members ?? []).flatMap((n) => (doc.nodes[n] ? [boxOf(doc.nodes[n])] : []))
    if (!boxes.length) continue
    const whole = wider(around(boxes))
    const holds = (group: string) => members!.some((n) => doc.nodes[n] && (n === group || isInside(doc, doc.nodes[n], group)))
    const shared = Object.values(doc.nodes).every((n) => members!.includes(n.id) || apart(boxOf(n), whole)) && groups.every(([group, box]) => holds(group) || apart(box, whole))
    out.set(id, shared ? [whole] : boxes.map(wider))
  }
  return out
}

/** Something an arrow can end at. A group counts as one large box. */
export type End = Node & { frame?: true }

const ends = new WeakMap<Doc, Map<string, End>>()
/** The node with this id, or the group with this id as a box. Nothing for an empty group. */
export function endOf(doc: Doc, id: string): End | undefined {
  if (doc.nodes[id] || !doc.groups[id]) return doc.nodes[id]
  let known = ends.get(doc)
  if (!known) {
    known = new Map(
      [...groupBoxes(doc), ...[...outlineBoxes(doc)].map(([group, [box]]) => [group, box!] as const)].map(([group, box]) => [
        group,
        { ...box, id: group, label: doc.groups[group]!.label, frame: true },
      ]),
    )
    ends.set(doc, known)
  }
  return known.get(id)
}

/** Zone borders. A zone placed by a person stays as it is, and the others are computed from the nodes inside. */
export function zoneBoxes(doc: Doc): Map<string, Box> {
  const sections = sectionsOf(doc)
  if (!sections.length) return zonesIn(doc)
  return new Map([undefined, ...sections.map((g) => g.id)].flatMap((key) => [...zonesIn(slice(doc, key))].map(([zone, box]) => [zoneKey(key, zone), box] as const)))
}

function zonesIn(doc: Doc): Map<string, Box> {
  const out = new Map<string, Box>()
  const template = templateOf(doc.meta.template)
  if (template.flow === 'free' || !template.zones.length) return out
  const columns = template.flow === 'columns' || doc.meta.down === true
  const zoned = Object.values(doc.nodes).filter((n) => n.zone)
  const reach = (n: Node) => {
    const b = boxOf(n)
    return (columns ? [b.x - ZONE_PAD, b.x + b.w + ZONE_PAD] : [b.y - ZONE_PAD, b.y + b.h + ZONE_PAD]) as [number, number]
  }
  // Wrapping a node that a person moved toward another zone would make zones overlap, so it is left out of the border.
  const strays = (n: Node) => {
    const [from, to] = reach(n)
    return zoned.some((o) => !o.pinned && o.zone !== n.zone && reach(o)[0] < to && reach(o)[1] > from)
  }
  const members = zoned.filter((n) => !n.pinned || !strays(n))
  const span = (nodes: Node[]) => {
    const b = nodes.map(boxOf)
    return {
      x0: Math.min(...b.map((n) => n.x)) - ZONE_PAD,
      x1: Math.max(...b.map((n) => n.x + n.w)) + ZONE_PAD,
      y0: Math.min(...b.map((n) => n.y)) - ZONE_PAD - ZONE_HEAD / 2,
      y1: Math.max(...b.map((n) => n.y + n.h)) + ZONE_PAD,
    }
  }
  const all = span(members)
  for (const { id } of template.zones) {
    const set = doc.zones[id]
    if (set?.hidden) continue
    if (set?.x !== undefined) {
      // Nodes the AI added after the zone was placed are still wrapped by widening it.
      const s = span(zoned.filter((n) => n.zone === id && !n.pinned))
      const [x, y] = [Math.min(set.x, s.x0), Math.min(set.y!, s.y0)]
      out.set(id, { x, y, w: Math.max(set.x + set.w!, s.x1) - x, h: Math.max(set.y! + set.h!, s.y1) - y })
      continue
    }
    const own = members.filter((n) => n.zone === id)
    if (!own.length) continue
    const s = span(own)
    const [x, y] = [columns ? s.x0 : all.x0, columns ? all.y0 : s.y0]
    out.set(id, { x, y, w: (columns ? s.x1 : all.x1) - x, h: (columns ? all.y1 : s.y1) - y })
  }
  return out
}
