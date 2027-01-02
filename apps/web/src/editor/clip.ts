import { foldingOf, sectionOfGroup, templateIn, type Command, type Doc, type Edge, type Group, type Node } from '@chatdraw/core'
import type { Point } from './gesture.ts'
import { depthOf, lookOf, moved } from './shapes.ts'

export interface Clip {
  nodes: Node[]
  edges: Edge[]
  /** Groups and sections that are included whole, and the groups inside. */
  groups?: Group[]
}
/** Where they are stored, and how far to move them so that the copy appears by away on the screen. Folding shifts what is beside a folded group. */
export function copiedBy(nodes: Node[], by: Point, doc: Doc): { nodes: Node[]; by: Point } {
  const stored = nodes.map((n) => doc.nodes[n.id]!)
  if (!stored.length) return { nodes, by }
  const { x, y } = foldingOf(doc)
  const [left, top] = [Math.min(...stored.map((n) => n.x)), Math.min(...stored.map((n) => n.y))]
  return { nodes: stored, by: { x: by.x + x.at(left) - left, y: by.y + y.at(top) - top } }
}
/** Commands that draw the shapes and the arrows between them again under new ids */
export function cloneOf({ nodes, edges, groups: copied = [] }: Clip, by: Point, ids: Map<string, string>, doc: Doc): Command[] {
  const idOf = (id: string) => ids.get(id) ?? ids.set(id, crypto.randomUUID()).get(id)!
  // An outer group has to be there before the ones inside it.
  const cloned = new Set<string>()
  /** The structure around a copied group, unless it is inside a copied section */
  const target = (g: Group): ReturnType<typeof templateIn> | undefined => {
    if (g.template) return
    const outer = copied.find((o) => o.id === g.parent)
    return outer ? target(outer) : templateIn(doc, sectionOfGroup(doc, g.parent))
  }
  const groups = copied
    .filter((g) => !g.around)
    .toSorted((a, b) => depthOf(a, copied) - depthOf(b, copied))
    // A structure with zones has no groups, so only the boxes arrive there.
    .filter((g) => !target(g)?.zones.length && cloned.add(g.id))
  /** Whether an arrow can end there. If the engine refused one arrow, nothing would be pasted. */
  const joins = (id: string, other: string) => {
    const group = copied.find((g) => g.id === id)
    if (!group) return true
    if (group.around) return !group.around.includes(other)
    // A box that was moved into the group its arrow points to
    for (let g = nodes.find((n) => n.id === other)?.group ?? other; g; g = copied.find((o) => o.id === g)?.parent ?? '') if (g === id) return false
    return cloned.has(id) && !['sequence', 'sets'].includes(target(group)?.flow ?? '')
  }
  const home = (group: string | undefined) => (group && cloned.has(group) ? { group: idOf(group) } : group && doc.groups[group] ? { group } : {})
  // A zone only has meaning inside its new section.
  const zoneIn = (n: Node) => (n.zone && n.group && cloned.has(n.group) ? { zone: n.zone } : {})
  const outlines = copied.flatMap(({ id, label, note, icon, emphasis, stroke, line, around = [] }): Command[] => {
    const members = around.filter((n) => nodes.some((m) => m.id === n)).map(idOf)
    return members.length > 1 ? [{ type: 'add_group', id: idOf(id), label, note, icon, emphasis, stroke, line, around: members }] : []
  })
  return [
    ...groups.flatMap(({ id, label, template, parent, icon, note, folded, emphasis, stroke, fill, line, box }): Command[] => [
      template
        ? { type: 'add_section', id: idOf(id), label, template }
        : {
            type: 'add_group',
            id: idOf(id),
            label,
            ...(parent && (cloned.has(parent) ? { parent: idOf(parent) } : doc.groups[parent] && { parent })),
            ...(note && { note }),
            ...(box && { box: moved(box, by) }),
          },
      ...(icon || folded || emphasis || stroke || fill || line ? [{ type: 'update_group', id: idOf(id), icon, folded, emphasis, stroke, fill, line } as Command] : []),
    ]),
    ...nodes.map(({ zone: _zone, pinned: _pinned, z: _z, group, in: sets, ...n }): Command => ({
      ...n,
      ...zoneIn({ ...n, zone: _zone, group }),
      ...(sets && { in: sets.filter((id) => nodes.some((m) => m.id === id)).map(idOf) }),
      type: 'add_node',
      id: idOf(n.id),
      x: Math.round(n.x + by.x),
      y: Math.round(n.y + by.y),
      ...home(group),
    })),
    ...outlines,
    ...edges.flatMap(({ from, to, label, dashed, emphasis, route, sides, labelAt, ...e }): Command[] => {
      if (!joins(from, to) || !joins(to, from)) return []
      // A message to itself only has meaning in a sequence, and a relation to itself only between tables.
      const { group, columns } = nodes.find((n) => n.id === from) ?? {}
      if (from === to && !columns && !(group && cloned.has(group)) && templateIn(doc, sectionOfGroup(doc, group)).flow !== 'sequence') return []
      const id = idOf(e.id)
      const look = lookOf(e)
      return [
        { type: 'connect', id, from: idOf(from), to: idOf(to), label, dashed, emphasis },
        ...(Object.keys(look).length || route || sides || labelAt ? [{ type: 'update_edge', id, ...look, route, sides, labelAt } as Command] : []),
      ]
    }),
  ]
}
