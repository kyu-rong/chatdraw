import {
  isInside,
  GROUP,
  boxOf,
  endOf,
  foldingOf,
  groupBoxes,
  insideNode,
  isCard,
  isEnd,
  linkable,
  messagesWith,
  portOf,
  sectionOf,
  sectionOfEnd,
  sectionOfGroup,
  sizeOf,
  TABLE,
  stacked,
  standIn,
  templateIn,
  visible,
  type Box,
  type Doc,
  type Edge,
  type Group,
  type Node,
  type Part,
  type Pt,
  type Shape,
} from '@chatdraw/core'
import { measure, pathOf } from '../canvas/renderer.ts'
import type { View } from '../canvas/view.ts'
import { locked } from '../shared/access.ts'
import type { SyncClient } from '../shared/sync.ts'
import type { End, Frame, Grip, Leg, Point, Side, Tool } from './gesture.ts'
import { around, depthOf, holds, hollow, middle, spin, within, zoneOf } from './shapes.ts'

const scratch = document.createElement('canvas').getContext('2d')!

/** What goes into a new group when these are grouped. If they come from different groups, a group that is picked with all its contents goes in as one. */
export function unitsOf(doc: Doc, picked: { nodes: Node[]; groups: Group[] }) {
  let nodes = picked.nodes
  let groups = picked.groups.filter((g) => !g.template && !g.around)
  for (;;) {
    const homes = new Set([...nodes.map((n) => n.group), ...groups.map((g) => g.parent)])
    if (homes.size < 2) return { parent: [...homes][0], nodes, groups }
    const chosen = new Set([...nodes, ...groups].map((x) => x.id))
    const whole = [...homes].find(
      (id) =>
        id && !doc.groups[id]!.template && Object.values(doc.nodes).every((n) => n.group !== id || chosen.has(n.id)) && Object.values(doc.groups).every((g) => g.parent !== id || chosen.has(g.id)),
    )
    // Boxes that stay behind in different groups are not taken out of them. An outline goes around them instead.
    if (!whole) return { parent: undefined, nodes, groups, apart: !picked.groups.length && picked.nodes.every((n) => n.group && !doc.groups[n.group]!.template) }
    nodes = nodes.filter((n) => n.group !== whole)
    groups = [...groups.filter((g) => g.parent !== whole && g.id !== whole), doc.groups[whole]!]
  }
}

/** Whether boundaries can be drawn by hand in this structure. Others have zones, or decide the place of groups themselves. */
export const takesAreas = (doc: Doc, group?: string) => ['free', 'layers'].includes(templateIn(doc, sectionOfGroup(doc, group)).flow)

/** Finds out what is pointed at and selected. It only reads the document and the selection. */
export class Targets {
  private view: View
  private sync: SyncClient
  private chosen: { readonly tool: Tool; readonly selection: Set<string> }

  constructor(view: View, sync: SyncClient, chosen: { readonly tool: Tool; readonly selection: Set<string> }) {
    this.view = view
    this.sync = sync
    this.chosen = chosen
  }
  get doc() {
    return this.sync.doc
  }

  /** The target when exactly one thing is selected */
  get selected() {
    return this.chosen.selection.size === 1 ? [...this.chosen.selection][0] : undefined
  }
  get picked() {
    const { edges, groups, zones } = this.sync.doc
    const { nodes } = foldingOf(this.sync.doc)
    const ids = [...this.chosen.selection]
    return {
      nodes: ids.flatMap((id) => nodes[id] ?? []),
      edges: ids.flatMap((id) => edges[id] ?? []),
      groups: ids.flatMap((id) => groups[id] ?? []),
      zones: ids.flatMap((id) => (zoneOf(id) ? [{ ...zones[zoneOf(id)!], id }] : [])),
    }
  }
  get bounds(): Box | undefined {
    const nodes = this.nodesIn(this.chosen.selection)
    return nodes.length ? around(nodes.map(boxOf)) : undefined
  }
  /** The document as shown, with folded groups as cards. Pointing and selecting always follow this one. */
  get shown() {
    return visible(this.sync.doc)
  }
  /** Groups inside a sequence decide where messages go, so they do not fold on their own. */
  foldable = (id: string) => {
    const { doc } = this.sync
    return Boolean(doc.groups[id] && (doc.groups[id].template || templateIn(doc, sectionOfGroup(doc, id)).flow !== 'sequence'))
  }
  /** The fold button at the top left corner of a group. That corner stays put when folding, so the same spot unfolds it. It keeps a clickable size when zoomed out. */
  get toggles() {
    const r = Math.max(9, 7 / this.view.camera.zoom)
    return this.view.scene.shapes.flatMap((s) => {
      if (s.kind !== 'group' || !this.foldable(s.id) || s.bounds.w < r * 4) return []
      // A section has no border, so the button goes right before its title.
      const inset = this.sync.doc.groups[s.id]!.template ? { x: 10, y: 24 } : { x: 0, y: 0 }
      return [{ id: s.id, r, x: s.bounds.x + inset.x, y: s.bounds.y + inset.y }]
    })
  }
  toggleAt(p: Point) {
    return locked || this.chosen.tool === 'select' ? this.toggles.findLast((t) => Math.hypot(t.x - p.x, t.y - p.y) <= t.r + 3 / this.view.camera.zoom)?.id : undefined
  }
  /** The groups that are open, the outer ones first. During a drag these are the saved sizes, because in the preview a group already grows around what is dragged. */
  get frames() {
    const { shown } = this
    const depth = (id: string) => depthOf(shown.groups[id]!, Object.values(shown.groups))
    return [...groupBoxes(shown)]
      .filter(([id]) => !isCard(shown, id))
      .map(([id, bounds]) => ({ id, bounds }))
      .sort((a, b) => depth(a.id) - depth(b.id))
  }
  /** The innermost open group around the middle of the box. What is drawn or dropped there goes into it, unless it goes around that group. */
  homeOf = (box: Box) => this.frames.findLast(({ bounds }) => within(middle(box), bounds) && !holds(box, bounds))?.id
  takesAreas = (group?: string) => takesAreas(this.doc, group)
  /** The circles of a Venn diagram at the point */
  circlesAt = ({ x, y }: Point, group: string | undefined) =>
    Object.values(this.shown.nodes)
      .filter((c) => c.set && c.group === group && insideNode(c, [x, y]))
      .map((c) => c.id)
  /** The zone or boundary that is selected alone, which has a size of its own to drag. */
  get framed() {
    const id = this.selected
    const group = id ? this.doc.groups[id] : undefined
    return zoneOf(id) || (group && !group.template && !group.folded && !group.around && this.takesAreas(id)) ? id : undefined
  }
  get zones() {
    return this.view.scene.shapes.filter((s) => s.kind === 'zone')
  }
  /** Areas with nothing in them yet. No box brings them along, so they are selected themselves. */
  get empty() {
    const { nodes, groups } = this.sync.doc
    return this.view.scene.shapes.filter((s) => s.kind === 'group' && groups[s.id] && !Object.values(nodes).some((n) => isInside(this.sync.doc, n, s.id)))
  }

  /** The target for connecting an arrow or editing a name. Prefers a shape inside a large empty one. */
  nodeAt(p: Point, pad = 0): Node | undefined {
    const under = stacked(this.shown).filter((n) => insideNode(n, [p.x, p.y], pad))
    const area = (n: Node) => sizeOf(n).w * sizeOf(n).h
    return under.findLast((n) => !hollow(n)) ?? under.sort((a, b) => area(a) - area(b))[0]
  }
  /** An empty shape is grabbed by its border or text. Clicking inside grabs what is behind it. */
  grabs(n: Node, p: Point): boolean {
    const at: [number, number] = [p.x, p.y]
    const near = 6 / this.view.camera.zoom
    if (!hollow(n) || this.chosen.selection.has(n.id)) return insideNode(n, at)
    if (insideNode(n, at, near) && !insideNode(n, at, -near)) return true
    const { w, h } = sizeOf(n)
    const c = { x: n.x + w / 2, y: n.y + h / 2 }
    return Boolean(n.label || n.icon) && Math.abs(p.x - c.x) < Math.min(w / 2, 70) && Math.abs(p.y - c.y) < Math.min(h / 2, 24)
  }
  /** The zone or group to select when its empty inside is clicked. A drag selects an area first. */
  areaAt(p: Point) {
    return this.view.scene.shapes.findLast((s) => (s.kind === 'zone' || s.kind === 'group') && within(p, s.bounds))?.id
  }
  /** An outline is grabbed by its line and its name only. What is inside belongs to other groups. */
  private outlined(s: Shape, p: Point) {
    const at = { x: p.x - s.x, y: p.y - s.y }
    return s.kind === 'outline' && s.prims.some((q) => q.kind === 'path' && (q.stroke ? scratch.isPointInStroke(pathOf(q), at.x, at.y) : scratch.isPointInPath(pathOf(q), at.x, at.y)))
  }
  /** Zones and groups are grabbed by their title row and border. Once selected, dragging the inside moves them too. */
  hit(p: Point, inside = true): string | undefined {
    const node = stacked(this.shown).findLast((n) => this.grabs(n, p))
    if (node) return node.id
    const reach = 6 / this.view.camera.zoom
    scratch.lineWidth = reach * 2
    return this.view.scene.shapes.findLast(
      (s) =>
        this.outlined(s, p) ||
        (s.kind === 'edge' &&
          // A thick line that merges several arrows is not a stored arrow, so it cannot be selected.
          this.sync.doc.edges[s.id] &&
          within(p, s.bounds, reach) &&
          s.prims.some((q) => q.kind === 'path' && (q.stroke ? scratch.isPointInStroke(pathOf(q), p.x, p.y) : scratch.isPointInPath(pathOf(q), p.x, p.y)))) ||
        ((s.kind === 'group' || s.kind === 'zone') &&
          within(p, s.bounds, reach) &&
          (p.y < s.bounds.y + (s.kind === 'zone' ? 28 : GROUP.head) || !within(p, s.bounds, -reach) || (inside && this.chosen.selection.has(s.id)))),
    )?.id
  }

  /** The text or icon right under the pointer. A double click edits it. */
  partAt(p: Point): { id: string; part: Part | 'icon' } | undefined {
    const node = this.nodeAt(p)
    // Text behind an opaque shape is not visible. Circles of a Venn diagram are see-through.
    const cover = node && !hollow(node) && !node.set ? node.id : undefined
    const { shapes, theme } = this.view.scene
    const pad = 3 / this.view.camera.zoom
    for (const s of [...shapes].reverse()) {
      if ((cover && s.id !== cover) || (s.kind === 'edge' && !this.sync.doc.edges[s.id]) || !within(p, s.bounds, pad)) continue
      const q = s.turned ? spin(p, { x: s.turned.cx, y: s.turned.cy }, -s.turned.angle) : p
      const at = { x: q.x - s.x, y: q.y - s.y }
      for (const prim of s.prims) {
        if (prim.kind === 'icon' && within(at, { ...prim, w: prim.size, h: prim.size }, pad)) return { id: s.id, part: 'icon' }
        if (prim.kind !== 'text' || !prim.part) continue
        const { w } = measure(prim, theme.font.family)
        const h = prim.size * 1.3
        if (within(at, { x: prim.align === 'middle' ? prim.x - w / 2 : prim.x, y: prim.y - h / 2, w, h }, pad)) return { id: s.id, part: prim.part }
      }
      // In a table, the column is edited even if the click misses the text.
      if (this.shown.nodes[s.id]?.columns && at.y > TABLE.head) return { id: s.id, part: 'columns' }
    }
  }

  /** What an arrow can end at: a shape, or a group as one large box */
  endAt(id: string) {
    // The shapes inside a folded group are not visible, so nothing can be connected to it.
    if (isCard(this.shown, id)) return
    return this.shown.nodes[id] || (this.shown.groups[id] && linkable(this.shown, id)) ? endOf(this.shown, id) : undefined
  }
  /** Where an arrow end attaches. It also attaches just outside the border. A group is caught by its title row and border, so that a new shape can still be dropped inside. */
  dock(p: Point, other?: string) {
    const reach = 12 / this.view.camera.zoom
    const node = this.nodeAt(p) ?? this.nodeAt(p, reach)
    if (node) return this.endAt(node.id)
    const group = this.view.scene.shapes.findLast((s) => s.kind === 'group' && within(p, s.bounds, reach) && (p.y < s.bounds.y + GROUP.head || !within(p, s.bounds, -reach)))
    scratch.lineWidth = reach * 2
    const outline = this.view.scene.shapes.findLast((s) => this.outlined(s, p))
    if (outline && !(other && this.shown.groups[outline.id]!.around!.includes(other))) return this.endAt(outline.id)
    const inside = (id: string | undefined): boolean => id !== undefined && (id === group!.id || inside(this.shown.groups[id]?.parent))
    return group && !(other && inside(this.shown.nodes[other] ? this.shown.nodes[other].group : other)) ? this.endAt(group.id) : undefined
  }
  /** Both ends of the arrow when it is the only selection. Dragging one connects it to another shape. */
  get ends(): [End, Point][] {
    const id = this.chosen.tool === 'select' ? this.selected : undefined
    const edge = id ? this.sync.doc.edges[id] : undefined
    const ends = edge && [edge.from, edge.to].every((v) => standIn(this.sync.doc, v) === v) && this.view.scene.shapes.find((s) => s.kind === 'edge' && s.id === id)?.points
    return ends
      ? [
          ['from', { x: ends[0]![0], y: ends[0]![1] }],
          ['to', { x: ends.at(-1)![0], y: ends.at(-1)![1] }],
        ]
      : []
  }
  /** The path of an arrow that can be dragged. Order decides a message in a sequence and the shape decides an arrow to itself. An arrow touching a card has a hidden end, so none of these can be moved. */
  pathOf(id: string): { edge: Edge; points: Pt[] } | undefined {
    const [edge, seen] = [this.sync.doc.edges[id], this.shown.edges[id]]
    if (!edge || edge.from === edge.to || seen?.from !== edge.from || seen.to !== edge.to || messagesWith(this.shown, edge)) return
    const points = this.view.scene.shapes.find((s) => s.kind === 'edge' && s.id === id)?.points
    return points && { edge, points }
  }
  /** Whether the click was on the label of the arrow, or on which straight part */
  legAt(id: string, p: Point): Leg | undefined {
    const path = this.pathOf(id)
    if (!path) return
    const { edge, points } = path
    const on = this.partAt(p)
    if (on?.id === id) {
      const lines = this.view.scene.shapes.find((s) => s.kind === 'edge' && s.id === id)!.prims.filter((q) => q.kind === 'text')
      return { edge, points, leg: 'label', from: { x: lines[0]!.x, y: (lines[0]!.y + lines.at(-1)!.y) / 2 } }
    }
    const far = points.slice(1).map(([x, y], i) => {
      const [px, py] = points[i]!
      return Math.max(Math.min(x, px) - p.x, p.x - Math.max(x, px), Math.min(y, py) - p.y, p.y - Math.max(y, py), 0)
    })
    return { edge, points, leg: far.indexOf(Math.min(...far)) }
  }
  /** A thick line that merges several arrows at a folded card */
  bundleAt(p: Point): string | undefined {
    const reach = 6 / this.view.camera.zoom
    scratch.lineWidth = reach * 2
    return this.view.scene.shapes.findLast(
      (s) => s.kind === 'edge' && !this.sync.doc.edges[s.id] && within(p, s.bounds, reach) && s.prims.some((q) => q.kind === 'path' && q.stroke && scratch.isPointInStroke(pathOf(q), p.x, p.y)),
    )?.id
  }

  /** The border on the side of the shape closest to the point */
  portNear(id: string, p: Point): Point {
    const ports = (['l', 'r', 't', 'b'] as const).map((side) => portOf(this.endAt(id)!, side, 0))
    const [x, y] = ports.reduce((a, b) => (Math.hypot(a[0] - p.x, a[1] - p.y) <= Math.hypot(b[0] - p.x, b[1] - p.y) ? a : b))
    return { x, y }
  }

  /** Whether an arrow can be attached to a side of the shape. In a sequence, messages go between the lifelines. */
  sided(id: string) {
    const { doc } = this.sync
    return isEnd(doc, id) && templateIn(doc, sectionOfEnd(doc, id)).flow !== 'sequence'
  }
  /** The side of the shape near the point. In the middle there is none, and the engine chooses. */
  sideAt(id: string, p: Point): Side | undefined {
    if (!this.sided(id)) return
    const end = this.endAt(id)!
    const { x, y, w, h } = boxOf(end)
    // The title row of a group is not a side.
    if (end.frame && within(p, { x, y, w, h }, -6 / this.view.camera.zoom) && p.y < y + GROUP.head) return
    const [dx, dy] = [(p.x - x - w / 2) / (w / 2), (p.y - y - h / 2) / (h / 2)]
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.6) return
    return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'l' : 'r') : dy < 0 ? 't' : 'b'
  }

  /** Connection points around a box. Dragging one makes an arrow. */
  handlesOf(id: string): (Point & { side: Side })[] {
    const { x, y, w, h } = boxOf(this.endAt(id)!)
    const out = 14 / this.view.camera.zoom
    return [
      { side: 'l', x: x - out, y: y + h / 2 },
      { side: 'r', x: x + w + out, y: y + h / 2 },
      { side: 't', x: x + w / 2, y: y - out },
      { side: 'b', x: x + w / 2, y: y + h + out },
    ]
  }
  frameOf(doc: Doc, ids: Iterable<string> = this.chosen.selection): Frame | undefined {
    const [only, more] = ids
    if (only && only === this.framed && !more) {
      const box = this.view.scene.shapes.find((s) => (s.kind === 'zone' || s.kind === 'group') && s.id === only)?.bounds
      return box && { ...box, angle: 0 }
    }
    const nodes = [...ids].flatMap((id) => doc.nodes[id] ?? [])
    if (!nodes.length) return
    if (nodes.length === 1) return { x: nodes[0]!.x, y: nodes[0]!.y, ...sizeOf(nodes[0]!), angle: nodes[0]!.angle ?? 0 }
    return { ...around(nodes.map(boxOf)), angle: 0 }
  }
  /** The size of a table follows from its columns, so it cannot be dragged. */
  private get fixed() {
    const { nodes } = this.picked
    return nodes.length > 0 && nodes.every((n) => n.columns)
  }
  /** Positions of the four corners and the rotation handle */
  gripsOf(f: Frame): [Grip, Point][] {
    if (this.fixed) return []
    const px = 1 / this.view.camera.zoom
    const pad = 5 * px
    const c = middle(f)
    const [l, r, t, b] = [f.x - pad, f.x + f.w + pad, f.y - pad, f.y + f.h + pad]
    const spots: [Grip, Point][] = [
      ['nw', { x: l, y: t }],
      ['ne', { x: r, y: t }],
      ['se', { x: r, y: b }],
      ['sw', { x: l, y: b }],
    ]
    // The fold button is in the first corner of a group.
    if (this.picked.groups.length) spots.shift()
    if (this.picked.nodes.length === 1) spots.push(['turn', { x: c.x, y: t - 28 * px }])
    return spots.map(([g, p]) => [g, spin(p, c, f.angle)])
  }
  gripAt(p: Point, touch = false): Grip | undefined {
    if (this.fixed || this.chosen.tool !== 'select' || (this.picked.groups.length && !this.framed) || (this.picked.zones.length && this.chosen.selection.size > 1)) return
    const f = this.frameOf(this.shown)
    if (!f) return
    const px = 1 / this.view.camera.zoom
    const spot = this.gripsOf(f).find(([, g]) => Math.hypot(g.x - p.x, g.y - p.y) <= (touch ? 16 : 8) * px)
    if (spot) return spot[0]
    // Dragging the border between corners stretches it in one direction.
    const q = spin(p, middle(f), -f.angle)
    const [near, far] = [2 * px, 7 * px]
    const beside = (v: number, from: number, size: number) => v > from && v < from + size
    if (f.h * this.view.camera.zoom > 24 && beside(q.y, f.y, f.h)) {
      if (q.x <= f.x + near && q.x >= f.x - far) return 'w'
      if (q.x >= f.x + f.w - near && q.x <= f.x + f.w + far) return 'e'
    }
    if (f.w * this.view.camera.zoom > 24 && beside(q.x, f.x, f.w)) {
      if (q.y <= f.y + near && q.y >= f.y - far) return 'n'
      if (q.y >= f.y + f.h - near && q.y <= f.y + f.h + far) return 's'
    }
  }

  /** The mark at the top right of a shape with a link. Clicking opens it in a new tab. */
  badgeOf(n: Node): Box {
    const px = 1 / this.view.camera.zoom
    const { w, h } = sizeOf(n)
    const c = spin({ x: n.x + w + px, y: n.y - 20 * px }, { x: n.x + w / 2, y: n.y + h / 2 }, n.angle ?? 0)
    return { x: c.x - 9 * px, y: c.y - 9 * px, w: 18 * px, h: 18 * px }
  }

  /** Selecting a group or zone moves every box inside. A Venn circle takes along the items that belong only to it. */
  nodesIn(ids: Iterable<string>): Node[] {
    const { groups } = this.sync.doc
    const wanted = new Set(ids)
    const areas = [...wanted].some(zoneOf) ? this.zones.filter((z) => wanted.has(z.id)) : []
    return stacked({ ...this.sync.doc, nodes: foldingOf(this.sync.doc).nodes }).filter((n) => {
      if (
        wanted.has(n.id) ||
        (n.in?.length && n.in.every((id) => wanted.has(id))) ||
        [...wanted].some((id) => groups[id]?.around?.includes(n.id)) ||
        areas.some((z) => within(middle(boxOf(n)), z.bounds))
      )
        return true
      for (let g = n.group; g; g = groups[g]?.parent) if (wanted.has(g)) return true
      return false
    })
  }
  withLinks = (nodes: Node[]) => [...nodes, ...this.linksAmong(nodes)].map((x) => x.id)
  linksAmong(nodes: Node[]): Edge[] {
    const ids = new Set([...nodes, ...this.sectionsAmong(nodes)].map((x) => x.id))
    return Object.values(this.sync.doc.edges)
      .filter((e) => ids.has(e.from) && ids.has(e.to))
      .sort((a, b) => (a.step ?? 0) - (b.step ?? 0))
  }
  /** Whether the group is one of these, or inside one */
  within = (id: string | undefined, ids: Set<string>): boolean => id !== undefined && (ids.has(id) || this.within(this.doc.groups[id]?.parent, ids))
  /** Dragging over an area picks only the boxes, so a group comes along when all of its boxes do. One box alone stays alone. */
  fullOf(nodes: Node[]): Set<string> {
    const { doc } = this.sync
    // While a group is folded, the nodes here are shifted copies, so only ids can be compared.
    const ids = new Set(nodes.map((n) => n.id))
    const full = (g: Group) => {
      if (nodes.length < 2) return false
      const mine = g.around ? g.around.map((id) => doc.nodes[id]) : Object.values(doc.nodes).filter((n) => isInside(doc, n, g.id))
      return mine.length > 0 && mine.every((n) => n && ids.has(n.id))
    }
    return new Set(
      Object.values(doc.groups)
        .filter(full)
        .map((g) => g.id),
    )
  }
  sectionsAmong(nodes: Node[]): Group[] {
    const { doc } = this.sync
    const ids = new Set(nodes.map((n) => n.id))
    const left = new Set(
      Object.values(doc.nodes)
        .filter((n) => !ids.has(n.id))
        .map((n) => sectionOf(doc, n)),
    )
    const whole = new Set(nodes.map((n) => sectionOf(doc, n)).filter((key) => key && !left.has(key)))
    const full = this.fullOf(nodes)
    // Copying a card must create another card. Copying only the contents would hide them inside the original.
    return Object.values(doc.groups).filter((g) => whole.has(sectionOfGroup(doc, g.id)) || this.within(g.id, this.chosen.selection) || full.has(g.id))
  }
}
