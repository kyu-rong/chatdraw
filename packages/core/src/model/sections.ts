import type { Doc, Group, Node, ZoneFrame } from './model.ts'
import { templateOf, type Template } from './templates.ts'

/**
 * 한 장에 여러 구조를 그린다. 구조(template)를 가진 그룹이 구역 하나이고, 어느 구역에도 들지 않은 것은
 * 문서의 구조(meta.template)를 따른다. 배치 엔진은 구역을 하나씩 떼어 별도의 문서처럼 다루므로 구역의 존재를 모른다.
 */
export type SectionKey = string | undefined

/** 그룹이 속한 구역. 구역 자신이면 그 id이다. */
export function sectionOfGroup(doc: Doc, group: string | undefined): SectionKey {
  for (let g = group; g; g = doc.groups[g]?.parent) if (doc.groups[g]?.template) return g
  return undefined
}
export const sectionOf = (doc: Doc, node: Node): SectionKey => sectionOfGroup(doc, node.group)
/** 접은 구역을 대신하는 카드(folding.ts)는 안에 배치할 것이 없으므로 빼고 센다. */
export const sectionsOf = (doc: Doc): Group[] => Object.values(doc.groups).filter((g) => g.template && !doc.nodes[g.id])
export const templateIn = (doc: Doc, key: SectionKey): Template => templateOf((key && doc.groups[key]?.template) || doc.meta.template)

/** 구역마다 같은 이름의 영역이 있을 수 있어, 저장하고 화면에 쓸 때는 구역의 id를 앞에 붙인다. */
export const zoneKey = (key: SectionKey, zone: string) => (key ? `${key}--${zone}` : zone)
export function zoneAt(id: string): { section: SectionKey; zone: string } {
  const at = id.lastIndexOf('--')
  return at < 0 ? { section: undefined, zone: id } : { section: id.slice(0, at), zone: id.slice(at + 2) }
}

// 같은 노드를 떼어 내면 늘 같은 객체가 나와야 크기를 다시 재지 않는다.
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

/** 구역 하나만 담은 문서 */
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
    edges: Object.fromEntries(Object.entries(doc.edges).filter(([, e]) => nodes[e.from] && nodes[e.to])),
    groups,
    zones,
  }
}

/** 떼어 내 배치한 구역을 제자리에 돌려놓는다. */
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
