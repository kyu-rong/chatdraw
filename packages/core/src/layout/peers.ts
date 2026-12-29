import { isInside } from '../geometry/boxes.ts'
import { sizeOf } from '../geometry/geometry.ts'
import type { Doc, Edge, Group, Node } from '../model/model.ts'

/**
 * Places that hold the same things, such as two availability zones. They are laid over each other and arranged once, then
 * drawn side by side. So the same role is at the same height in each, and a place that lacks one shows a gap.
 */

/**
 * Which item of a later place stands for which one of the first. An outline decides it, and the drawing made from that outline keeps it.
 * An item can have one twin among regions and another among the zones of a region, so each pair is kept with the place it was found in.
 */
export type Twins = Map<string, string>
const pairIn = (place: string, id: string) => `${place} ${id}`
/** The place itself. An id is never empty. */
const placeOf = (id: string) => pairIn('', id)

/** An item of one place, and how far it is from the corner of the space that all its twins share */
export interface Spot {
  id: string
  dx: number
  dy: number
}

export interface Peers {
  /** The diagram with only the first of each set of places, which also holds what only the others have */
  doc: Doc
  /** For the first place of each set, what every place has at each spot */
  rows: Map<string, Map<string, Spot>[]>
  twins: Twins
}

/** Whether two ids differ only in a letter or two, such as "db-a" and "db-c" */
function akin(a: string, b: string) {
  let [start, end] = [0, 0]
  const short = Math.min(a.length, b.length)
  while (start < short && a[start] === b[start]) start++
  while (end < short - start && a.at(-1 - end) === b.at(-1 - end)) end++
  return start + end >= 2 && Math.max(a.length, b.length) - start - end <= 2
}

const itemsIn = (doc: Doc, group: string): (Node | Group)[] => [...Object.values(doc.groups).filter((g) => g.parent === group), ...Object.values(doc.nodes).filter((n) => n.group === group)]

/** Pairs what is directly in two places: by icon, by name, by id, and what is then left in the order it was added. The names of a draft are stand-ins, all the same. */
function pairsOf(doc: Doc, first: string, other: string, draft: boolean) {
  const pairs = new Map<string, string>()
  const free = itemsIn(doc, first)
  let sure = 0
  let rest = itemsIn(doc, other)
  const most = Math.max(free.length, rest.length)
  const tests: ((a: Node | Group, b: Node | Group) => boolean)[] = [(a, b) => !draft && a.label === b.label, (a, b) => Boolean(a.icon) && a.icon === b.icon, (a, b) => akin(a.id, b.id), () => true]
  tests.forEach((same, i) => {
    rest = rest.filter((b) => {
      const at = free.findIndex((a) => Boolean(doc.groups[a.id]) === Boolean(doc.groups[b.id]) && same(a, b))
      if (at < 0) return true
      pairs.set(b.id, free.splice(at, 1)[0]!.id)
      if (i < tests.length - 1) sure++
      return false
    })
  })
  return { pairs, alike: sure * 2 >= most }
}

export function peersOf(real: Doc, bars: Set<string>, known?: Twins, draft = false): Peers {
  const doc: Doc = { ...real, nodes: { ...real.nodes }, groups: { ...real.groups }, edges: {} }
  const rows: Peers['rows'] = new Map()
  const twins: Twins = new Map()
  /** What each item is laid over in the end, which is where its arrows go */
  const over = new Map<string, string>()
  const inside = (group: string) =>
    Object.values(doc.nodes)
      .filter((n) => isInside(doc, n, group))
      .map((n) => n.id)

  /** Lays one place over another, and returns which of its nodes is at which spot. */
  const unite = (first: string, other: string, spots = new Map<string, string>()) => {
    const pairs = known
      ? new Map(
          itemsIn(doc, other).flatMap(({ id }) => {
            const twin = known.get(pairIn(other, id))
            return twin ? [[id, twin] as const] : []
          }),
        )
      : pairsOf(doc, first, other, draft).pairs
    for (const [id, twin] of pairs) twins.set(pairIn(other, id), twin)
    over.set(other, first)
    for (const { id } of itemsIn(doc, other)) {
      const twin = pairs.get(id)
      if (doc.groups[id]) {
        if (twin && doc.groups[twin]) {
          unite(twin, id, spots)
          continue
        }
        for (const n of inside(id)) spots.set(n, n)
        doc.groups[id] = { ...doc.groups[id], parent: first }
      } else if (twin && doc.nodes[twin]) {
        const [a, b] = [sizeOf(doc.nodes[twin]), sizeOf(doc.nodes[id]!)]
        doc.nodes[twin] = { ...doc.nodes[twin], w: Math.max(a.w, b.w), h: Math.max(a.h, b.h) }
        over.set(id, twin)
        spots.set(twin, id)
        delete doc.nodes[id]
      } else {
        doc.nodes[id] = { ...doc.nodes[id]!, group: first }
        spots.set(id, id)
      }
    }
    delete doc.groups[other]
    return spots
  }

  const visit = (parent?: string) => {
    const places = Object.values(doc.groups).filter((g) => g.parent === parent && g.line === 'dashed' && inside(g.id).length && !inside(g.id).some((id) => bars.has(id)))
    const same = (a: string, b: string) => (known ? known.get(placeOf(b)) === a : pairsOf(doc, a, b, draft).alike)
    while (places.length) {
      const first = places.shift()!.id
      const others = places.filter((g) => same(first, g.id))
      if (!others.length) continue
      const each = [new Map(inside(first).map((id) => [id, id])), ...others.map((g) => unite(first, g.id))]
      for (const g of others) {
        twins.set(placeOf(g.id), first)
        places.splice(places.indexOf(g), 1)
      }
      rows.set(
        first,
        each.map(
          (spots) =>
            new Map(
              [...spots].map(([spot, id]) => {
                const [cell, own] = [sizeOf(doc.nodes[spot]!), sizeOf(real.nodes[id]!)]
                return [spot, { id, dx: (cell.w - own.w) / 2, dy: (cell.h - own.h) / 2 }]
              }),
            ),
        ),
      )
    }
    for (const g of Object.values(doc.groups)) if (g.parent === parent) visit(g.id)
  }
  visit()
  if (!rows.size) return { doc: real, rows, twins }

  const first = (id: string): string => (over.has(id) ? first(over.get(id)!) : id)
  const edges = Object.values(real.edges).map((e): Edge => ({ ...e, from: first(e.from), to: first(e.to) }))
  doc.edges = Object.fromEntries(edges.filter((e) => e.from !== e.to).map((e) => [`${e.from} ${e.to}`, e]))
  return { doc, rows, twins }
}
