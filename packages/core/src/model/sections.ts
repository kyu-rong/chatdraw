import { isEnd, scales, type Doc, type Group, type Node, type Scale, type ZoneFrame } from './model.ts'
import { templateOf, type Template } from './templates.ts'

/**
 * One canvas can hold several structures. Each group with a structure (template) is one section, and anything outside a section
 * follows the structure of the document (meta.template). The layout engine receives sections one by one as separate documents, so it does not know that they exist.
 */
export type SectionKey = string | undefined

/** The section a group belongs to. For the section itself, its own id. */
export function sectionOfGroup(doc: Doc, group: string | undefined): SectionKey {
  for (let g = group; g; g = doc.groups[g]?.parent) if (doc.groups[g]?.template) return g
  return undefined
}
export const sectionOf = (doc: Doc, node: Node): SectionKey => sectionOfGroup(doc, node.group)
/** The section that an end of an arrow is in. It can be a node or a group. */
export const sectionOfEnd = (doc: Doc, id: string): SectionKey => sectionOfGroup(doc, doc.nodes[id] ? doc.nodes[id].group : id)
/** Whether an arrow can end at this group as a whole. In a sequence and a Venn diagram, arrows have other meanings. */
export const linkable = (doc: Doc, group: string) => !doc.groups[group]?.template && !['sequence', 'sets'].includes(templateIn(doc, sectionOfGroup(doc, group)).flow)
/** Leaves out cards that stand for folded sections (folding.ts), since they have nothing to lay out inside. */
export const sectionsOf = (doc: Doc): Group[] => Object.values(doc.groups).filter((g) => g.template && !doc.nodes[g.id])
/** How a box can stand out by its size. Some structures decide the size of boxes themselves. */
export function scalesFor(doc: Doc, node: Node): readonly Scale[] {
  const { flow } = templateIn(doc, sectionOf(doc, node))
  if (flow === 'sequence' || flow === 'sets' || node.columns || node.shape === 'text') return []
  return flow === 'layers' || flow === 'free' ? scales : ['large']
}
export const templateIn = (doc: Doc, key: SectionKey): Template => templateOf((key && doc.groups[key]?.template) || doc.meta.template)

/** Sections can have zones with the same name, so the section id is put in front when storing and drawing them. */
export const zoneKey = (key: SectionKey, zone: string) => (key ? `${key}--${zone}` : zone)
export function zoneAt(id: string): { section: SectionKey; zone: string } {
  const at = id.lastIndexOf('--')
  return at < 0 ? { section: undefined, zone: id } : { section: id.slice(0, at), zone: id.slice(at + 2) }
}

// Slicing the same node must always give the same object, or its size would be measured again.
const loose = new WeakMap<Node, Node>()
const looseOf = (n: Node, key: SectionKey): Node => {
  if (!key || n.group !== key) return n
  let out = loose.get(n)
  if (!out) {
    const { group: _, ...rest } = n
    loose.set(n, (out = rest))
  }
  return out
}

/** A document holding just one section */
export function slice(doc: Doc, key: SectionKey): Doc {
  if (!Object.values(doc.groups).some((g) => g.template)) return doc
  const nodes = Object.fromEntries(
    Object.values(doc.nodes)
      .filter((n) => sectionOf(doc, n) === key)
      .map((n) => [n.id, looseOf(n, key)]),
  )
  const groups = Object.fromEntries(
    Object.values(doc.groups)
      .filter((g) => !g.template && sectionOfGroup(doc, g.id) === key)
      .map(({ parent, ...g }) => [g.id, { ...g, ...(parent && parent !== key && { parent }) }]),
  )
  const zones: Record<string, ZoneFrame> = {}
  for (const frame of Object.values(doc.zones)) {
    const { section, zone } = zoneAt(frame.id)
    if (section === key) zones[zone] = { ...frame, id: zone }
  }
  const { down: _, ...meta } = doc.meta
  const down = key ? doc.groups[key]!.down : doc.meta.down
  return {
    meta: { ...meta, template: templateIn(doc, key).id, ...(down && { down }) },
    nodes,
    edges: Object.fromEntries(Object.entries(doc.edges).filter(([, e]) => isEnd({ nodes, groups }, e.from) && isEnd({ nodes, groups }, e.to))),
    groups,
    zones,
  }
}

/** Puts a section that was laid out separately back in place. */
export function merge(doc: Doc, key: SectionKey, part: Doc): Doc {
  if (!sectionsOf(doc).length) return part
  const nodes = { ...doc.nodes }
  for (const n of Object.values(part.nodes)) {
    if (n !== looseOf(doc.nodes[n.id]!, key)) nodes[n.id] = key && !n.group ? { ...n, group: key } : n
  }
  const { down } = part.meta
  if (!key) {
    const { down: _, ...meta } = doc.meta
    return { ...doc, nodes, meta: down === doc.meta.down ? doc.meta : { ...meta, ...(down && { down }) } }
  }
  const { down: was, ...group } = doc.groups[key]!
  return { ...doc, nodes, groups: down === was ? doc.groups : { ...doc.groups, [key]: { ...group, ...(down && { down }) } } }
}
