import { sectionOfGroup, templateIn, type Command, type Doc, type Edge, type Group, type Node } from '@chatdraw/core'
import type { Point } from './gesture.ts'
import { lookOf } from './shapes.ts'

export interface Clip {
  nodes: Node[]
  edges: Edge[]
  /** Sections that are included whole, and the groups inside. The copy becomes a new section. */
  groups?: Group[]
}
/** Commands that draw the shapes and the arrows between them again under new ids */
export function cloneOf({ nodes, edges, groups = [] }: Clip, by: Point, ids: Map<string, string>, doc: Doc): Command[] {
  const idOf = (id: string) => ids.get(id) ?? ids.set(id, crypto.randomUUID()).get(id)!
  const cloned = new Set(groups.map((g) => g.id))
  const home = (group: string | undefined) => (group && cloned.has(group) ? { group: idOf(group) } : group && doc.groups[group] ? { group } : {})
  // A zone only has meaning inside its new section.
  const zoneIn = (n: Node) => (n.zone && n.group && cloned.has(n.group) ? { zone: n.zone } : {})
  return [
    ...groups.flatMap(({ id, label, template, parent, icon, note, folded, emphasis, fill }): Command[] => [
      template
        ? { type: 'add_section', id: idOf(id), label, template }
        : { type: 'add_group', id: idOf(id), label, ...(parent && { parent: cloned.has(parent) ? idOf(parent) : parent }), ...(note && { note }) },
      ...(icon || folded || emphasis || fill ? [{ type: 'update_group', id: idOf(id), icon, folded, emphasis, fill } as Command] : []),
    ]),
    ...nodes.map(({ zone: _zone, pinned: _pinned, z: _z, group, in: sets, ...n }): Command => ({
      ...n,
      ...zoneIn({ ...n, zone: _zone, group }),
      ...(sets && { in: sets.filter((id) => nodes.some((m) => m.id === id)).map(idOf) }),
      type: 'draw_node',
      id: idOf(n.id),
      x: Math.round(n.x + by.x),
      y: Math.round(n.y + by.y),
      ...home(group),
    })),
    ...edges.flatMap(({ from, to, label, dashed, emphasis, route, sides, labelAt, ...e }): Command[] => {
      // A message to itself only has meaning in a sequence, and a relation to itself only between tables.
      const { group, columns } = nodes.find((n) => n.id === from) ?? {}
      if (from === to && !columns && !(group && cloned.has(group)) && templateIn(doc, sectionOfGroup(doc, group)).flow !== 'sequence') return []
      const id = idOf(e.id)
      const look = lookOf(e)
      return [
        { type: 'connect', id, from: idOf(from), to: idOf(to), label, dashed, emphasis },
        ...(Object.keys(look).length ? [{ type: 'style', id, ...look } as Command] : []),
        ...(route || sides || labelAt ? [{ type: 'bend_edge', id, route, sides, labelAt } as Command] : []),
      ]
    }),
  ]
}
