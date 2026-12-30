import { sectionOfGroup, templateIn, type Command, type Doc, type Edge, type Group, type Node } from '@chatdraw/core'
import type { Point } from './gesture.ts'
import { depthOf, lookOf, moved } from './shapes.ts'

export interface Clip {
  nodes: Node[]
  edges: Edge[]
  /** Sections that are included whole, and the groups inside. The copy becomes a new section. */
  groups?: Group[]
}
/** Commands that draw the shapes and the arrows between them again under new ids */
export function cloneOf({ nodes, edges, groups: copied = [] }: Clip, by: Point, ids: Map<string, string>, doc: Doc): Command[] {
  const idOf = (id: string) => ids.get(id) ?? ids.set(id, crypto.randomUUID()).get(id)!
  // An outer group has to be there before the ones inside it.
  const groups = copied.filter((g) => !g.around).toSorted((a, b) => depthOf(a, copied) - depthOf(b, copied))
  const cloned = new Set(groups.map((g) => g.id))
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
        : { type: 'add_group', id: idOf(id), label, ...(parent && { parent: cloned.has(parent) ? idOf(parent) : parent }), ...(note && { note }), ...(box && { box: moved(box, by) }) },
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
