import { boxOf, insideNode, sectionOf, sectionOfGroup, sidesOf, sizeOf, standIn, zoneAt, type Box, type Command, type Look, type Node } from '@chatdraw/core'
import { t } from '../shared/i18n.ts'
import { cloneOf, copiedBy } from './clip.ts'
import type { Gesture } from './gesture.ts'
import { FIRST_COLUMNS, PRESET, boxy, holds, hollow, landing, lookOf, middle, moved, newTable, touching, zoneOf } from './shapes.ts'
import type { Targets } from './targets.ts'

/** Turns a gesture into commands. The preview and the actual change use the same ones. */
export function commandsFor(at: Targets, look: Look, g: Gesture | undefined, final: boolean): Command[] {
  if (g?.kind === 'draw' && g.box)
    return g.shape === 'area' ? enclosing(at, g.id, g.box, final) : [{ type: 'add_node', id: g.id, label: '', shape: g.shape, ...look, ...(g.shape === 'rect' && newTable(at.doc)), ...g.box }]
  if (g?.kind === 'turn' && g.angle !== undefined) return [{ type: 'update_node', id: g.node.id, angle: g.angle }]
  if (g?.kind === 'resize' && g.next) {
    const { frame: f, next } = g
    if (g.zone) return [{ type: 'set_zone', id: g.zone, box: { x: next.x, y: next.y, w: next.w, h: next.h } }]
    if (g.group) return [{ type: 'update_group', id: g.group, box: { x: next.x, y: next.y, w: next.w, h: next.h } }]
    if (g.nodes.length === 1) return [{ type: 'update_node', id: g.nodes[0]!.id, x: next.x, y: next.y, w: next.w, h: next.h }]
    const [kx, ky] = [next.w / f.w, next.h / f.h]
    return g.nodes.map((n) => {
      const size = sizeOf(n)
      // For a shape lying on its side, width and height are swapped.
      const [w, h] = (n.angle ?? 0) % 180 ? [size.w * ky, size.h * kx] : [size.w * kx, size.h * ky]
      const c = { x: next.x + (n.x + size.w / 2 - f.x) * kx, y: next.y + (n.y + size.h / 2 - f.y) * ky }
      return { type: 'update_node', id: n.id, x: Math.round(c.x - w / 2), y: Math.round(c.y - h / 2), w: Math.max(8, Math.round(w)), h: Math.max(8, Math.round(h)) }
    })
  }
  if (g?.kind === 'connect')
    return g.over
      ? [
          { type: 'connect', id: g.id, from: g.from, to: g.over },
          { type: 'update_edge', id: g.id, ...look, ...(g.side || g.onto ? { sides: sidesOf(g.side, g.onto) } : {}) },
        ]
      : []
  if (g?.kind === 'rewire') {
    const { id, sides, route } = g.edge
    const pinned = sidesOf(g.end === 'from' ? g.onto : sides?.from, g.end === 'to' ? g.onto : sides?.to)
    if (g.over && g.over !== g.edge[g.end]) return [{ type: 'update_edge', id, [g.end]: g.over, ...(g.onto && { sides: pinned }) }]
    if (g.over) return g.onto === (route ?? sides)?.[g.end] ? [] : [{ type: 'update_edge', id, route: null, sides: pinned }]
    return final ? [] : [{ type: 'remove', id: g.edge.id }]
  }
  if (g?.kind === 'bend') return g.next ? [{ type: 'update_edge', id: g.on.edge.id, ...g.next }] : []
  if (g?.kind === 'erase')
    return final ? removalOf(at, g.ids) : [...g.ids].flatMap((id): Command[] => (at.doc.groups[id] ? [] : [{ type: at.doc.edges[id] ? 'update_edge' : 'update_node', id, opacity: 20 }]))
  if (g?.kind === 'grow') return branches(at, g, final)
  if (g?.kind === 'order') return g.after === undefined ? [] : [{ type: 'update_edge', id: g.edge.id, after: g.after }]
  if (g?.kind !== 'move' || !g.by) return []
  const { by } = g
  if (g.copy) {
    const copy = copiedBy(g.nodes, by, at.doc)
    return cloneOf({ ...g, nodes: copy.nodes }, copy.by, g.ids, at.doc)
  }
  const zones = g.zones.map(({ id, box }): Command => ({ type: 'set_zone', id: zoneOf(id)!, box: moved(box, by) }))
  for (const { id, box } of g.spans) zones.push({ type: 'update_group', id, box: moved(box, by) })
  if (final && g.boxes.length)
    for (const { id, parent, bounds } of g.lifted) {
      const home = (bounds ? landing(g, bounds).into : g.into) ?? sectionOfGroup(at.doc, id)
      if (home !== parent) zones.push({ type: 'update_group', id, parent: home ?? null })
    }
  // Something in a section stays in it even when dropped on empty space, so that it is still laid out in the same figure.
  const homeOf = (n: Node) => landing(g, boxOf(n)).into ?? sectionOf(at.doc, n)
  const zoneFor = (n: Node) => {
    const { zone } = landing(g, boxOf(n))
    const target = zone === undefined ? undefined : zoneAt(zone)
    return target && target.section === sectionOf(at.doc, n) && target.zone !== n.zone ? { zone: target.zone } : {}
  }
  /** The circles of a Venn diagram that an item is dropped in. Dropped outside all of them, it keeps the ones it had. */
  const circlesOf = (n: Node) => {
    const { x, y } = middle(boxOf(n))
    const circles = at.circlesAt({ x: x + by.x, y: y + by.y }, n.group)
    return circles.length ? circles : n.in!
  }
  return zones.concat(
    g.nodes.map((n): Command => ({
      type: 'update_node',
      id: n.id,
      x: Math.round(n.x + by.x),
      y: Math.round(n.y + by.y),
      // Membership does not change while dragging, so that borders do not sway with the mouse.
      ...(final && g.boxes.length && !g.whole && !g.full.has(n.group!) && n.group !== homeOf(n) && { group: homeOf(n) ?? null }),
      ...(final && zoneFor(n)),
      ...(final && n.in?.length && !g.nodes.some((m) => m.set) && String(circlesOf(n)) !== String(n.in) && { in: circlesOf(n) }),
    })),
  )
}

/** Draws a boundary. On release, what lies inside it and was not in another boundary there goes into it. */
function enclosing(at: Targets, id: string, box: Box, final: boolean): Command[] {
  const parent = at.homeOf(box)
  if (!at.takesAreas(parent)) return []
  const nodes = final ? Object.values(at.doc.nodes).filter((n) => n.group === parent && at.shown.nodes[n.id] && holds(box, boxOf(at.shown.nodes[n.id]!))) : []
  const groups = final ? at.frames.filter(({ id: g, bounds }) => at.doc.groups[g]!.parent === parent && !at.doc.groups[g]!.template && holds(box, bounds)) : []
  return [
    { type: 'add_group', id, label: t().area, box, ...(parent && { parent }) },
    ...nodes.map((n): Command => ({ type: 'update_node', id: n.id, x: at.shown.nodes[n.id]!.x, y: at.shown.nodes[n.id]!.y, group: id })),
    ...groups.map((g): Command => ({ type: 'update_group', id: g.id, parent: id })),
  ]
}

/** Removing a shape removes its arrows too, so the arrows go first. A card looks like one piece, so its contents are removed as well. */
export function removalOf(at: Targets, picked: Iterable<string>): Command[] {
  const { edges, groups } = at.doc
  const ids = [...picked].flatMap((id) => (groups[id]?.folded ? [...at.nodesIn([id]).map((n) => n.id), ...Object.keys(groups).filter((g) => g !== id && standIn(at.doc, g) === id), id] : [id]))
  return ids
    .sort((a, b) => Number(Boolean(edges[b])) - Number(Boolean(edges[a])))
    .map((id) => (zoneOf(id) ? { type: 'set_zone', id: zoneOf(id)!, hidden: true } : { type: 'remove', id, contents: 'keep' }))
}

/** Commands that place a shape of the same kind next to the selected one and connect them. Finds a spot that overlaps nothing. */
function branches(at: Targets, { from, way: [dx, dy], ids }: Gesture & { kind: 'grow' }, final: boolean): Command[] {
  const shape = boxy(from)
  const size = from.shape === 'text' ? PRESET.rect : sizeOf(from)
  const [b, c] = [boxOf(from), middle(boxOf(from))]
  const [stepX, stepY] = [size.w + 32, size.h + 32]
  const others = Object.values(at.shown.nodes)
    .filter((n) => !hollow(n) || !insideNode(n, [c.x, c.y]) || n.id === from.id)
    .map(boxOf)
  const spots = (shift: number) =>
    ids.map((_, i) => {
      const aside = i - (ids.length - 1) / 2 + shift
      const x = dx ? c.x + dx * (b.w / 2 + 96 + size.w / 2) : c.x + aside * stepX
      const y = dy ? c.y + dy * (b.h / 2 + 64 + size.h / 2) : c.y + aside * stepY
      return { x: Math.round(x - size.w / 2), y: Math.round(y - size.h / 2) }
    })
  let place = spots(0)
  for (let i = 1; place.some((p) => others.some((o) => touching({ ...p, ...size }, o, 8))); i++) place = spots(i % 2 ? (i + 1) / 2 : -i / 2)
  const faint = final ? {} : { opacity: 40 }
  return ids.flatMap(({ node, edge }, i): Command[] => [
    {
      type: 'add_node',
      id: node,
      label: '',
      shape,
      ...(from.columns && { columns: FIRST_COLUMNS }),
      ...lookOf(from),
      ...faint,
      ...place[i]!,
      w: size.w,
      h: size.h,
      ...(from.group && { group: from.group }),
    },
    { type: 'connect', id: edge, from: from.id, to: node },
    ...(final ? [] : [{ type: 'update_edge', id: edge, ...faint } as Command]),
  ])
}
