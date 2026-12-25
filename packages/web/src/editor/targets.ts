import {
  GROUP,
  boxOf,
  foldingOf,
  insideNode,
  isCard,
  messagesWith,
  portOf,
  sectionOf,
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
} from '@any-draw/core'
import { measure, pathOf } from '../canvas/renderer.ts'
import type { View } from '../canvas/view.ts'
import type { SyncClient } from '../shared/sync.ts'
import type { End, Frame, Grip, Leg, Point, Tool } from './gesture.ts'
import { around, hollow, middle, spin, within, zoneOf } from './shapes.ts'

const scratch = document.createElement('canvas').getContext('2d')!

/** 무엇을 가리키고 골랐는지 알아낸다. 문서와 선택을 읽기만 하고 고치지 않는다. */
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

  /** 하나만 골랐을 때의 대상 */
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
  /** 접은 그룹을 카드로 바꾼, 화면에 보이는 문서. 가리키고 고르는 일은 모두 이 문서를 따른다. */
  get shown() {
    return visible(this.sync.doc)
  }
  /** 시퀀스 안의 묶음은 메시지의 자리를 정하므로 따로 접지 않는다. */
  foldable = (id: string) => {
    const { doc } = this.sync
    return Boolean(doc.groups[id] && (doc.groups[id].template || templateIn(doc, sectionOfGroup(doc, id)).flow !== 'sequence'))
  }
  /** 그룹의 왼쪽 위 모서리에 다는 접기 단추. 접어도 이 모서리는 움직이지 않아 같은 자리를 눌러 다시 펼 수 있다. 멀리서 보아도 누를 수 있는 크기를 지킨다. */
  get toggles() {
    const r = Math.max(9, 7 / this.view.camera.zoom)
    return this.view.scene.shapes.flatMap((s) => {
      if (s.kind !== 'group' || !this.foldable(s.id) || s.bounds.w < r * 4) return []
      // 구역은 테두리가 없으므로 제목 바로 앞에 둔다.
      const inset = this.sync.doc.groups[s.id]!.template ? { x: 10, y: 24 } : { x: 0, y: 0 }
      return [{ id: s.id, r, x: s.bounds.x + inset.x, y: s.bounds.y + inset.y }]
    })
  }
  toggleAt(p: Point) {
    return this.chosen.tool === 'select' ? this.toggles.findLast((t) => Math.hypot(t.x - p.x, t.y - p.y) <= t.r + 3 / this.view.camera.zoom)?.id : undefined
  }
  get zones() {
    return this.view.scene.shapes.filter((s) => s.kind === 'zone')
  }

  /** 선을 잇거나 이름을 고칠 대상. 속이 빈 큰 도형보다 그 안의 도형을 먼저 고른다. */
  nodeAt(p: Point, pad = 0): Node | undefined {
    const under = stacked(this.shown).filter((n) => insideNode(n, [p.x, p.y], pad))
    const area = (n: Node) => sizeOf(n).w * sizeOf(n).h
    return under.findLast((n) => !hollow(n)) ?? under.sort((a, b) => area(a) - area(b))[0]
  }
  /** 속이 빈 도형은 테두리와 글자를 눌러야 잡힌다. 안쪽을 누르면 뒤에 있는 것이 잡힌다. */
  grabs(n: Node, p: Point): boolean {
    const at: [number, number] = [p.x, p.y]
    const near = 6 / this.view.camera.zoom
    if (!hollow(n) || this.chosen.selection.has(n.id)) return insideNode(n, at)
    if (insideNode(n, at, near) && !insideNode(n, at, -near)) return true
    const { w, h } = sizeOf(n)
    const c = { x: n.x + w / 2, y: n.y + h / 2 }
    return Boolean(n.label || n.icon) && Math.abs(p.x - c.x) < Math.min(w / 2, 70) && Math.abs(p.y - c.y) < Math.min(h / 2, 24)
  }
  /** 빈 안쪽을 눌렀을 때 고를 영역이나 그룹. 끌면 범위 선택이 먼저다. */
  areaAt(p: Point) {
    return this.view.scene.shapes.findLast((s) => (s.kind === 'zone' || s.kind === 'group') && within(p, s.bounds))?.id
  }
  /** 영역과 그룹은 제목 줄과 테두리로 잡는다. 이미 골랐으면 안쪽을 끌어도 움직인다. */
  hit(p: Point, inside = true): string | undefined {
    const node = stacked(this.shown).findLast((n) => this.grabs(n, p))
    if (node) return node.id
    const reach = 6 / this.view.camera.zoom
    scratch.lineWidth = reach * 2
    return this.view.scene.shapes.findLast(
      (s) =>
        (s.kind === 'edge' &&
          // 여러 선을 합친 굵은 선은 저장된 선이 아니므로 고르지 않는다.
          this.sync.doc.edges[s.id] &&
          within(p, s.bounds, reach) &&
          s.prims.some((q) => q.kind === 'path' && (q.stroke ? scratch.isPointInStroke(pathOf(q), p.x, p.y) : scratch.isPointInPath(pathOf(q), p.x, p.y)))) ||
        ((s.kind === 'group' || s.kind === 'zone') &&
          within(p, s.bounds, reach) &&
          (p.y < s.bounds.y + (s.kind === 'zone' ? 28 : GROUP.head) || !within(p, s.bounds, -reach) || (inside && this.chosen.selection.has(s.id)))),
    )?.id
  }

  /** 바로 아래에 보이는 글자나 아이콘. 두 번 누르면 그것을 고친다. */
  partAt(p: Point): { id: string; part: Part | 'icon' } | undefined {
    const node = this.nodeAt(p)
    // 불투명한 도형 뒤에 있는 글자는 보이지 않는다. 벤 다이어그램의 원은 비쳐 보인다.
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
      // 테이블에서는 글자를 정확히 누르지 않아도 컬럼을 고친다.
      if (this.shown.nodes[s.id]?.columns && at.y > TABLE.head) return { id: s.id, part: 'columns' }
    }
  }

  /** 선의 끝이 붙을 도형. 테두리 바로 바깥에서도 붙는다. */
  dock(p: Point) {
    const node = this.nodeAt(p) ?? this.nodeAt(p, 12 / this.view.camera.zoom)
    // 접은 그룹에는 선을 이을 도형이 보이지 않는다.
    return node && isCard(this.shown, node.id) ? undefined : node
  }
  /** 하나만 고른 화살표의 양 끝. 끌면 다른 도형에 다시 잇는다. */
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
  /** 끌어 옮길 수 있는 선의 경로. 시퀀스의 메시지는 순서가, 자기를 가리키는 선은 도형이 자리를 정하고, 카드에 닿은 선은 원래 끝이 보이지 않아 옮길 수 없다. */
  pathOf(id: string): { edge: Edge; points: Pt[] } | undefined {
    const [edge, seen] = [this.sync.doc.edges[id], this.shown.edges[id]]
    if (!edge || edge.from === edge.to || seen?.from !== edge.from || seen.to !== edge.to || messagesWith(this.shown, edge)) return
    const points = this.view.scene.shapes.find((s) => s.kind === 'edge' && s.id === id)?.points
    return points && { edge, points }
  }
  /** 누른 곳이 그 선의 이름인지, 몇 번째 곧은 부분인지 */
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
  /** 접은 카드에 닿아 여러 선이 하나로 합쳐진 굵은 선 */
  bundleAt(p: Point): string | undefined {
    const reach = 6 / this.view.camera.zoom
    scratch.lineWidth = reach * 2
    return this.view.scene.shapes.findLast(
      (s) => s.kind === 'edge' && !this.sync.doc.edges[s.id] && within(p, s.bounds, reach) && s.prims.some((q) => q.kind === 'path' && q.stroke && scratch.isPointInStroke(pathOf(q), p.x, p.y)),
    )?.id
  }

  /** 도형에서 그 점과 가장 가까운 쪽의 테두리 */
  portNear(id: string, p: Point): Point {
    const ports = (['l', 'r', 't', 'b'] as const).map((side) => portOf(this.shown.nodes[id]!, side, 0))
    const [x, y] = ports.reduce((a, b) => (Math.hypot(a[0] - p.x, a[1] - p.y) <= Math.hypot(b[0] - p.x, b[1] - p.y) ? a : b))
    return { x, y }
  }

  /** 박스 둘레의 연결점. 끌면 화살표가 된다. */
  handlesOf(id: string): Point[] {
    const { x, y, w, h } = boxOf(this.shown.nodes[id]!)
    const out = 14 / this.view.camera.zoom
    return [
      { x: x - out, y: y + h / 2 },
      { x: x + w + out, y: y + h / 2 },
      { x: x + w / 2, y: y - out },
      { x: x + w / 2, y: y + h + out },
    ]
  }
  frameOf(doc: Doc, ids: Iterable<string> = this.chosen.selection): Frame | undefined {
    const [only, more] = ids
    if (zoneOf(only) && !more) {
      const box = this.zones.find((z) => z.id === only)?.bounds
      return box && { ...box, angle: 0 }
    }
    const nodes = [...ids].flatMap((id) => doc.nodes[id] ?? [])
    if (!nodes.length) return
    if (nodes.length === 1) return { x: nodes[0]!.x, y: nodes[0]!.y, ...sizeOf(nodes[0]!), angle: nodes[0]!.angle ?? 0 }
    return { ...around(nodes.map(boxOf)), angle: 0 }
  }
  /** 테이블의 크기는 컬럼에서 정해지므로 끌어서 바꿀 수 없다. */
  private get fixed() {
    const { nodes } = this.picked
    return nodes.length > 0 && nodes.every((n) => n.columns)
  }
  /** 네 모서리와 회전 손잡이의 자리 */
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
    if (this.picked.nodes.length === 1) spots.push(['turn', { x: c.x, y: t - 28 * px }])
    return spots.map(([g, p]) => [g, spin(p, c, f.angle)])
  }
  gripAt(p: Point, touch = false): Grip | undefined {
    if (this.fixed || this.chosen.tool !== 'select' || this.picked.groups.length || (this.picked.zones.length && this.chosen.selection.size > 1)) return
    const f = this.frameOf(this.shown)
    if (!f) return
    const px = 1 / this.view.camera.zoom
    const spot = this.gripsOf(f).find(([, g]) => Math.hypot(g.x - p.x, g.y - p.y) <= (touch ? 16 : 8) * px)
    if (spot) return spot[0]
    // 모서리 사이의 테두리를 끌면 한쪽으로만 늘어난다.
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

  /** 주소가 있는 도형의 오른쪽 위에 다는 표시. 누르면 새 탭에서 연다. */
  badgeOf(n: Node): Box {
    const px = 1 / this.view.camera.zoom
    const { w, h } = sizeOf(n)
    const c = spin({ x: n.x + w + px, y: n.y - 20 * px }, { x: n.x + w / 2, y: n.y + h / 2 }, n.angle ?? 0)
    return { x: c.x - 9 * px, y: c.y - 9 * px, w: 18 * px, h: 18 * px }
  }

  /** 그룹이나 영역을 고르면 안에 든 박스를 모두 옮긴다. 벤 다이어그램의 원은 그 원에만 속한 항목을 데리고 간다. */
  nodesIn(ids: Iterable<string>): Node[] {
    const { groups } = this.sync.doc
    const wanted = new Set(ids)
    const areas = [...wanted].some(zoneOf) ? this.zones.filter((z) => wanted.has(z.id)) : []
    return stacked({ ...this.sync.doc, nodes: foldingOf(this.sync.doc).nodes }).filter((n) => {
      if (wanted.has(n.id) || (n.in?.length && n.in.every((id) => wanted.has(id))) || areas.some((z) => within(middle(boxOf(n)), z.bounds))) return true
      for (let g = n.group; g; g = groups[g]?.parent) if (wanted.has(g)) return true
      return false
    })
  }
  withLinks = (nodes: Node[]) => [...nodes, ...this.linksAmong(nodes)].map((x) => x.id)
  linksAmong(nodes: Node[]): Edge[] {
    const ids = new Set(nodes.map((n) => n.id))
    return Object.values(this.sync.doc.edges)
      .filter((e) => ids.has(e.from) && ids.has(e.to))
      .sort((a, b) => (a.step ?? 0) - (b.step ?? 0))
  }
  sectionsAmong(nodes: Node[]): Group[] {
    const { doc } = this.sync
    const left = new Set(
      Object.values(doc.nodes)
        .filter((n) => !nodes.includes(n))
        .map((n) => sectionOf(doc, n)),
    )
    const whole = new Set(nodes.map((n) => sectionOf(doc, n)).filter((key) => key && !left.has(key)))
    // 카드를 복사하면 카드가 하나 더 생겨야 한다. 안의 것만 복사하면 원래 카드 속에 숨는다.
    return Object.values(doc.groups).filter((g) => whole.has(sectionOfGroup(doc, g.id)) || this.chosen.selection.has(standIn(doc, g.id)))
  }
}
