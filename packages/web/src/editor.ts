import {
  GROUP,
  boxOf,
  execute,
  foldingOf,
  insideNode,
  isCard,
  lookSchema,
  messagesWith,
  portOf,
  sectionOf,
  sectionOfGroup,
  sizeOf,
  stacked,
  standIn,
  templateIn,
  turn,
  unfoldedMoves,
  visible,
  zoneBoxes,
  type Box,
  type Change,
  type Command,
  type Doc,
  type Edge,
  type Group,
  type Look,
  type Node,
  type ShapeName,
} from '@any-draw/core'
import { pathOf } from './renderer.ts'
import type { SyncClient } from './sync.ts'
import { calm, type View } from './view.ts'

export type Tool = 'select' | 'hand' | 'arrow' | 'eraser' | ShapeName
export type Boxy = Exclude<ShapeName, 'text'>
type Point = { x: number; y: number }
type Edges = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
type Grip = Edges | 'turn'
type End = 'from' | 'to'
/** 고른 도형을 감싸는 네모. 하나만 골랐으면 도형과 함께 기울어진다. */
interface Frame extends Box {
  angle: number
}

type Gesture =
  | { kind: 'pan'; last: Point }
  | { kind: 'marquee'; start: Point; at: Point; base: string[]; under?: string }
  | { kind: 'connect'; id: string; from: string; at: Point; over?: string }
  | { kind: 'rewire'; edge: Edge; end: End; at: Point; over?: string }
  | { kind: 'grow'; from: Node; way: [number, number]; ids: { node: string; edge: string }[] }
  /** 시퀀스의 메시지를 위아래로 끌어 순서를 바꾼다. after가 undefined면 그대로이다. */
  | { kind: 'order'; edge: Edge; after?: string | null }
  | { kind: 'erase'; ids: Set<string>; last: Point }
  | { kind: 'draw'; shape: ShapeName; id: string; start: Point; box?: Box }
  | { kind: 'resize'; grip: Edges; nodes: Node[]; zone?: string; frame: Frame; hold: Point; next?: Frame }
  | { kind: 'turn'; node: Node; frame: Frame; angle?: number }
  | {
      kind: 'move'
      nodes: Node[]
      zones: { id: string; box: Box }[]
      edges: Edge[]
      groups: Group[]
      start: Point
      by?: Point
      boxes: { id: string; bounds: Box }[]
      into?: string
      whole: boolean
      keys: boolean
      copy: boolean
      ids: Map<string, string>
    }

const SELECT = '#2f5fe0'
const FLASH_MS = 1600
const MIN = 16
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
/** 끌지 않고 누르기만 했을 때의 크기 */
const PRESET: Record<Boxy, { w: number; h: number }> = { rect: { w: 176, h: 72 }, pill: { w: 176, h: 56 }, ellipse: { w: 176, h: 96 }, diamond: { w: 184, h: 120 } }
const boxy = (n: Node): Boxy => (!n.shape || n.shape === 'text' ? 'rect' : n.shape)
/** 속이 비어 뒤가 보이는 도형. 글자는 테두리가 없어도 속이 빈 것으로 보지 않는다. */
const hollow = (n: Node) => n.fill === 'none' && n.shape !== 'text'
const scratch = document.createElement('canvas').getContext('2d')!
const within = (p: Point, b: Box, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad
const touching = (a: Box, b: Box, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad
const middle = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })
const spin = (p: Point, c: Point, angle: number): Point => {
  const [x, y] = turn([p.x, p.y], [c.x, c.y], angle)
  return { x, y }
}
const around = (boxes: Box[]): Box => {
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))]
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }
}
const LOOK = Object.keys(lookSchema.shape) as (keyof Look)[]
export const lookOf = (item: Look): Look => Object.fromEntries(LOOK.filter((k) => item[k] !== undefined).map((k) => [k, item[k]]))

/** 화면과 선택에서 영역을 다른 것과 구별하는 이름 */
export const zoneOf = (id: string | undefined) => (id?.startsWith('zone:') ? id.slice(5) : undefined)

export interface Clip {
  nodes: Node[]
  edges: Edge[]
  /** 통째로 든 구역과 그 안의 그룹. 사본은 새 구역이 된다. */
  groups?: Group[]
}
/** 도형과 그 사이의 선을 새 id로 한 벌 더 그리는 명령 */
function cloneOf({ nodes, edges, groups = [] }: Clip, by: Point, ids: Map<string, string>, doc: Doc): Command[] {
  const idOf = (id: string) => ids.get(id) ?? ids.set(id, crypto.randomUUID()).get(id)!
  const cloned = new Set(groups.map((g) => g.id))
  const home = (group: string | undefined) => (group && cloned.has(group) ? { group: idOf(group) } : group && doc.groups[group] ? { group } : {})
  // 영역은 새 구역 안에서만 뜻이 있다.
  const zoneIn = (n: Node) => (n.zone && n.group && cloned.has(n.group) ? { zone: n.zone } : {})
  return [
    ...groups.flatMap(({ id, label, template, parent, icon, note, folded }): Command[] => [
      template
        ? { type: 'add_section', id: idOf(id), label, template }
        : { type: 'add_group', id: idOf(id), label, ...(parent && { parent: cloned.has(parent) ? idOf(parent) : parent }), ...(note && { note }) },
      ...(icon || folded ? [{ type: 'update_group', id: idOf(id), icon, folded } as Command] : []),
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
    ...edges.flatMap(({ from, to, label, dashed, emphasis, ...e }): Command[] => {
      // 자신에게 보내는 메시지는 시퀀스 안에서만 뜻이 있다.
      const group = nodes.find((n) => n.id === from)?.group
      if (from === to && !(group && cloned.has(group)) && templateIn(doc, sectionOfGroup(doc, group)).flow !== 'sequence') return []
      const id = idOf(e.id)
      const look = lookOf(e)
      return [{ type: 'connect', id, from: idOf(from), to: idOf(to), label, dashed, emphasis }, ...(Object.keys(look).length ? [{ type: 'style', id, ...look } as Command] : [])]
    }),
  ]
}

/** 마우스와 키보드 조작을 명령으로 바꾼다. 문서를 직접 고치지 않고 항상 sync.submit을 거친다. */
export class Editor {
  tool: Tool = 'select'
  /** 켜면 도형을 그린 뒤에도 같은 도구를 계속 쓴다. */
  locked = false
  selection = new Set<string>()
  /** 다음에 그릴 도형의 모양. 마지막으로 고른 꾸밈을 이어받는다. */
  look: Look = { fill: 'none' }
  /** 글자를 쓰는 동안에는 손잡이를 숨긴다. */
  typing = false
  onChange = () => {}
  onEdit = (_id: string) => {}
  /** 그 자리에 이름을 받아 새 도형을 만든다. */
  onDraw = (_center: Point, _shape: Boxy, _options: { from?: string; keepEmpty?: boolean }) => {}
  /** 그 자리에서 시작하는 테두리 없는 글자를 받는다. */
  onText = (_at: Point) => {}
  private gesture?: Gesture
  private hover?: string
  /** 마우스 아래에 있는 접기 단추의 그룹 */
  private toggle?: string
  private handle?: Point
  private grip?: Grip
  private end?: End
  private guides: { x?: number; y?: number } = {}
  private space = false
  /** 마지막 마우스 위치(화면 좌표)와 함께 누른 키 */
  private at: Point = { x: 0, y: 0 }
  private pressed: Point = { x: 0, y: 0 }
  private mods = { shift: false, alt: false, cmd: false }
  private flashes = new Map<string, number>()
  private cursors = new Map<string, { name: string } & Point>()
  private view: View
  private sync: SyncClient
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, view: View, sync: SyncClient) {
    this.canvas = canvas
    this.view = view
    this.sync = sync
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId)
      this.read(e)
      this.pressed = this.at
      this.down(e)
      this.showCursor()
      this.onChange()
    })
    canvas.addEventListener('pointermove', (e) => {
      this.read(e)
      const p = this.pointer
      if (e.timeStamp - this.lastCursor > 50) {
        this.lastCursor = e.timeStamp
        this.sync.cursor(p.x, p.y)
      }
      if (this.gesture) this.track()
      else this.point(p)
    })
    canvas.addEventListener('pointerup', (e) => {
      this.read(e)
      this.up()
    })
    canvas.addEventListener('pointercancel', () => this.cancel())
    canvas.addEventListener('pointerleave', () => !this.gesture && this.point(undefined))
    canvas.addEventListener('dblclick', (e) => {
      if (this.tool !== 'select') return
      this.read(e)
      if (this.toggleAt(this.pointer)) return
      const hit = this.nodeAt(this.pointer)?.id ?? this.hit(this.pointer, false)
      if (hit && isCard(this.shown, hit)) return this.fold(hit)
      if (hit) this.onEdit(hit)
      else this.onText(this.pointer)
    })
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        // 마우스 휠은 Shift를 누르면 좌우로 움직인다. macOS는 운영체제가 이미 바꿔 준다.
        const [dx, dy] = e.shiftKey && !e.deltaX ? [e.deltaY, 0] : [e.deltaX, e.deltaY]
        if (e.ctrlKey || e.metaKey) this.view.zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.01))
        else this.view.pan(dx, dy)
      },
      { passive: false },
    )
    canvas.addEventListener('keydown', (e) => {
      const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] as [number, number] | undefined
      if (e.key === ' ') this.space = true
      else if (e.key === 'Escape' && this.gesture?.kind === 'grow') this.cancel()
      else if (way && (isMac ? e.metaKey : e.ctrlKey) && !e.shiftKey && !e.altKey) this.grow(way)
      else if (way && e.altKey) this.walk(way)
      else if (way && !e.metaKey && !e.ctrlKey) this.nudge(way[0] * (e.shiftKey ? 1 : 8), way[1] * (e.shiftKey ? 1 : 8))
      else return
      e.preventDefault()
      this.showCursor()
    })
    // 방향키를 누르고 있는 동안의 이동은 손을 뗄 때 한 번에 반영해, 실행 취소도 한 번이면 되게 한다.
    canvas.addEventListener('keyup', (e) => {
      if (e.key === ' ') this.space = false
      else if (e.key.startsWith('Arrow') && this.gesture?.kind !== 'grow') this.settle()
      this.showCursor()
    })
    canvas.addEventListener('blur', () => {
      this.space = false
      this.settle()
    })
    // 끄는 도중에 Shift나 Alt를 누르거나 떼면 마우스를 움직이지 않아도 바로 반영한다.
    for (const type of ['keydown', 'keyup'] as const) {
      addEventListener(type, (e) => {
        if (!['Shift', 'Alt', 'Meta', 'Control'].includes(e.key)) return
        this.read(e)
        if (!this.gesture) return
        if (this.gesture.kind === 'grow') return void (type === 'keyup' && !this.mods.cmd && this.up())
        if (e.key === 'Alt') e.preventDefault() // Windows에서 메뉴 막대로 초점이 넘어가지 않게 한다.
        this.track()
      })
    }
  }

  private read(e: PointerEvent | MouseEvent | KeyboardEvent) {
    if ('offsetX' in e) this.at = { x: e.offsetX, y: e.offsetY }
    this.mods = { shift: e.shiftKey, alt: e.altKey, cmd: isMac ? e.metaKey : e.ctrlKey }
  }
  private get pointer() {
    return this.view.toWorld(this.at.x, this.at.y)
  }

  /** 하나만 골랐을 때의 대상 */
  get selected() {
    return this.selection.size === 1 ? [...this.selection][0] : undefined
  }
  get picked() {
    const { edges, groups, zones } = this.sync.doc
    const { nodes } = foldingOf(this.sync.doc)
    const ids = [...this.selection]
    return {
      nodes: ids.flatMap((id) => nodes[id] ?? []),
      edges: ids.flatMap((id) => edges[id] ?? []),
      groups: ids.flatMap((id) => groups[id] ?? []),
      zones: ids.flatMap((id) => (zoneOf(id) ? [{ ...zones[zoneOf(id)!], id }] : [])),
    }
  }
  get bounds(): Box | undefined {
    const nodes = this.nodesIn(this.selection)
    return nodes.length ? around(nodes.map(boxOf)) : undefined
  }
  /** 도구 막대 아래의 안내 문구를 고르는 기준 */
  get doing() {
    return this.gesture?.kind
  }

  setTool(tool: Tool) {
    this.tool = tool
    this.point(undefined)
    if (tool !== 'select' && tool !== 'hand') this.selection.clear()
    this.showCursor()
    this.onChange()
    this.view.repaint('overlay')
  }
  select(...ids: string[]) {
    this.selection = new Set(this.seen(ids))
    this.onChange()
    this.view.repaint('overlay')
  }
  /** 접은 그룹 안에 있는 것은 그 카드로 바꾼다. 보이지 않는 것을 고른 채로 두면 모르는 사이에 지워질 수 있다. */
  private seen(ids: Iterable<string>) {
    const { doc } = this.sync
    return [...ids].map((id) => standIn(doc, id)).filter((id) => !doc.edges[id] || this.shown.edges[id])
  }
  /** 접은 그룹을 카드로 바꾼, 화면에 보이는 문서. 가리키고 고르는 일은 모두 이 문서를 따른다. */
  private get shown() {
    return visible(this.sync.doc)
  }
  /** 고른 그룹이나 고른 도형을 감싼 그룹을 접거나 편다. */
  fold(...picked: string[]) {
    const { nodes, groups } = this.sync.doc
    const ids = new Set((picked.length ? picked : [...this.selection]).flatMap((id) => (groups[id] ? id : (nodes[id]?.group ?? []))).filter(this.foldable))
    const folded = [...ids].some((id) => !groups[id]!.folded)
    if (ids.size) this.run(...[...ids].map((id): Command => ({ type: 'update_group', id, folded })))
    this.point(undefined)
  }
  /** 시퀀스 안의 묶음은 메시지의 자리를 정하므로 따로 접지 않는다. */
  foldable = (id: string) => {
    const { doc } = this.sync
    return Boolean(doc.groups[id] && (doc.groups[id].template || templateIn(doc, sectionOfGroup(doc, id)).flow !== 'sequence'))
  }
  /** 그룹의 왼쪽 위 모서리에 다는 접기 단추. 접어도 이 모서리는 움직이지 않아 같은 자리를 눌러 다시 펼 수 있다. 멀리서 보아도 누를 수 있는 크기를 지킨다. */
  private get toggles() {
    const r = Math.max(9, 7 / this.view.camera.zoom)
    return this.view.scene.shapes.flatMap((s) => {
      if (s.kind !== 'group' || !this.foldable(s.id) || s.bounds.w < r * 4) return []
      // 구역은 테두리가 없으므로 제목 바로 앞에 둔다.
      const inset = this.sync.doc.groups[s.id]!.template ? { x: 10, y: 24 } : { x: 0, y: 0 }
      return [{ id: s.id, r, x: s.bounds.x + inset.x, y: s.bounds.y + inset.y }]
    })
  }
  private toggleAt(p: Point) {
    return this.tool === 'select' ? this.toggles.findLast((t) => Math.hypot(t.x - p.x, t.y - p.y) <= t.r + 3 / this.view.camera.zoom)?.id : undefined
  }

  selectAll = () => this.select(...this.withLinks(Object.values(this.sync.doc.nodes)), ...this.zones.map((z) => z.id))
  /** 오른쪽 클릭한 것을 고른다. 이미 고른 것 위라면 선택을 그대로 둔다. */
  pick(e: MouseEvent) {
    this.cancel()
    this.read(e)
    const hit = this.nodeAt(this.pointer)?.id ?? this.hit(this.pointer) ?? this.areaAt(this.pointer)
    if (!hit) this.select()
    else if (!this.selection.has(hit)) this.select(hit)
  }
  cancel() {
    this.gesture = undefined
    this.guides = {}
    this.view.show(this.sync.doc, true)
    this.showCursor()
    this.onChange()
    this.view.repaint('overlay')
  }
  /** 하던 동작, 도구, 선택의 순서로 하나씩 물러난다. */
  escape() {
    if (this.gesture) this.cancel()
    else if (this.tool !== 'select') this.setTool('select')
    else this.select()
  }

  /** 서버에서 새 문서가 왔을 때 부른다. 끌고 있는 중이면 끌던 상태를 새 문서 위에 다시 얹는다. */
  refresh(change?: Change) {
    const { doc } = this.sync
    const zones = zoneBoxes(doc)
    for (const id of this.selection) if (!doc.nodes[id] && !doc.edges[id] && !doc.groups[id] && !zones.has(zoneOf(id) ?? '')) this.selection.delete(id)
    this.selection = new Set(this.seen(this.selection))
    const g = this.gesture
    const used = !g
      ? []
      : g.kind === 'move' || g.kind === 'resize'
        ? g.nodes.map((n) => n.id)
        : g.kind === 'turn'
          ? [g.node.id]
          : g.kind === 'connect'
            ? [g.from]
            : g.kind === 'grow'
              ? [g.from.id]
              : []
    if (used.some((id) => !doc.nodes[id]) || (g?.kind === 'rewire' && !doc.edges[g.edge.id])) this.gesture = undefined
    if (g?.kind === 'erase') for (const id of g.ids) if (!doc.nodes[id] && !doc.edges[id] && !doc.groups[id]) g.ids.delete(id)
    if ((g?.kind === 'connect' || g?.kind === 'rewire') && g.over && !doc.nodes[g.over]) g.over = undefined
    this.preview()
    if (change?.actor.kind === 'agent') {
      const until = performance.now() + FLASH_MS
      // 자리만 밀린 것까지 강조하면 무엇이 새로 생겼는지 알 수 없다.
      for (const p of change.patches) if (p.op === 'put' || (p.op === 'merge' && Object.keys(p.value).some((key) => key !== 'x' && key !== 'y'))) this.flashes.set(standIn(doc, p.id), until)
    }
    this.onChange()
    this.view.repaint('overlay')
  }

  setCursor(id: string, name: string, at?: Point) {
    if (at) this.cursors.set(id, { name, x: at.x, y: at.y })
    else this.cursors.delete(id)
    this.view.repaint('overlay')
  }

  // ─ 무엇을 가리키는지 ─────────────────────────────

  /** 선을 잇거나 이름을 고칠 대상. 속이 빈 큰 도형보다 그 안의 도형을 먼저 고른다. */
  private nodeAt(p: Point, pad = 0): Node | undefined {
    const under = stacked(this.shown).filter((n) => insideNode(n, [p.x, p.y], pad))
    const area = (n: Node) => sizeOf(n).w * sizeOf(n).h
    return under.findLast((n) => !hollow(n)) ?? under.sort((a, b) => area(a) - area(b))[0]
  }
  /** 속이 빈 도형은 테두리와 글자를 눌러야 잡힌다. 안쪽을 누르면 뒤에 있는 것이 잡힌다. */
  private grabs(n: Node, p: Point): boolean {
    const at: [number, number] = [p.x, p.y]
    const near = 6 / this.view.camera.zoom
    if (!hollow(n) || this.selection.has(n.id)) return insideNode(n, at)
    if (insideNode(n, at, near) && !insideNode(n, at, -near)) return true
    const { w, h } = sizeOf(n)
    const c = { x: n.x + w / 2, y: n.y + h / 2 }
    return Boolean(n.label || n.icon) && Math.abs(p.x - c.x) < Math.min(w / 2, 70) && Math.abs(p.y - c.y) < Math.min(h / 2, 24)
  }
  private get zones() {
    return this.view.scene.shapes.filter((s) => s.kind === 'zone')
  }
  /** 빈 안쪽을 눌렀을 때 고를 영역이나 그룹. 끌면 범위 선택이 먼저다. */
  private areaAt(p: Point) {
    return this.view.scene.shapes.findLast((s) => (s.kind === 'zone' || s.kind === 'group') && within(p, s.bounds))?.id
  }
  /** 영역과 그룹은 제목 줄과 테두리로 잡는다. 이미 골랐으면 안쪽을 끌어도 움직인다. */
  private hit(p: Point, inside = true): string | undefined {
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
          (p.y < s.bounds.y + (s.kind === 'zone' ? 28 : GROUP.head) || !within(p, s.bounds, -reach) || (inside && this.selection.has(s.id)))),
    )?.id
  }

  /** 선의 끝이 붙을 도형. 테두리 바로 바깥에서도 붙는다. */
  private dock(p: Point) {
    const node = this.nodeAt(p) ?? this.nodeAt(p, 12 / this.view.camera.zoom)
    // 접은 그룹에는 선을 이을 도형이 보이지 않는다.
    return node && isCard(this.shown, node.id) ? undefined : node
  }
  /** 하나만 고른 화살표의 양 끝. 끌면 다른 도형에 다시 잇는다. */
  private get ends(): [End, Point][] {
    const id = this.tool === 'select' ? this.selected : undefined
    const edge = id ? this.sync.doc.edges[id] : undefined
    const ends = edge && [edge.from, edge.to].every((v) => standIn(this.sync.doc, v) === v) && this.view.scene.shapes.find((s) => s.kind === 'edge' && s.id === id)?.ends
    return ends
      ? [
          ['from', { x: ends[0][0], y: ends[0][1] }],
          ['to', { x: ends[1][0], y: ends[1][1] }],
        ]
      : []
  }
  /** 도형에서 그 점과 가장 가까운 쪽의 테두리 */
  private portNear(id: string, p: Point): Point {
    const ports = (['l', 'r', 't', 'b'] as const).map((side) => portOf(this.shown.nodes[id]!, side, 0))
    const [x, y] = ports.reduce((a, b) => (Math.hypot(a[0] - p.x, a[1] - p.y) <= Math.hypot(b[0] - p.x, b[1] - p.y) ? a : b))
    return { x, y }
  }

  /** 박스 둘레의 연결점. 끌면 화살표가 된다. */
  private handlesOf(id: string): Point[] {
    const { x, y, w, h } = boxOf(this.shown.nodes[id]!)
    const out = 14 / this.view.camera.zoom
    return [
      { x: x - out, y: y + h / 2 },
      { x: x + w + out, y: y + h / 2 },
      { x: x + w / 2, y: y - out },
      { x: x + w / 2, y: y + h + out },
    ]
  }

  private frameOf(doc: Doc, ids: Iterable<string> = this.selection): Frame | undefined {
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
  /** 네 모서리와 회전 손잡이의 자리 */
  private gripsOf(f: Frame): [Grip, Point][] {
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
  private gripAt(p: Point, touch = false): Grip | undefined {
    if (this.tool !== 'select' || this.picked.groups.length || (this.picked.zones.length && this.selection.size > 1)) return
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
  private badgeOf(n: Node): Box {
    const px = 1 / this.view.camera.zoom
    const { w, h } = sizeOf(n)
    const c = spin({ x: n.x + w + px, y: n.y - 20 * px }, { x: n.x + w / 2, y: n.y + h / 2 }, n.angle ?? 0)
    return { x: c.x - 9 * px, y: c.y - 9 * px, w: 18 * px, h: 18 * px }
  }

  /** 마우스 아래에 있는 것을 기억해 테두리와 연결점, 커서 모양으로 알려 준다. */
  private point(p: Point | undefined) {
    const px = 1 / this.view.camera.zoom
    const { doc } = this.sync
    const was = [this.hover, this.handle?.x, this.handle?.y, this.grip, this.end, this.toggle].join()
    this.toggle = p && this.toggleAt(p)
    this.end = p && this.ends.find(([, at]) => Math.hypot(at.x - p.x, at.y - p.y) <= 9 * px)?.[0]
    this.grip = p && this.gripAt(p)
    const connects = this.tool === 'select' || this.tool === 'arrow'
    // 연결점은 박스 바깥에 있으므로, 그쪽으로 옮겨 가는 동안에도 박스를 가리킨 것으로 본다.
    const near = p && this.hover && doc.nodes[this.hover] && within(p, boxOf(this.shown.nodes[this.hover]!), 24 * px) ? this.hover : undefined
    const over = p && connects && !this.grip && !this.end ? (this.tool === 'arrow' ? this.dock(p)?.id : this.hit(p)) : undefined
    this.hover = this.end ? undefined : this.grip ? near : over && doc.nodes[over] ? over : connects ? (near ?? over) : undefined
    this.handle = p && !this.grip && this.tool === 'select' && this.hover && doc.nodes[this.hover] ? this.handlesOf(this.hover).find((h) => Math.hypot(h.x - p.x, h.y - p.y) < 10 * px) : undefined
    if (was === [this.hover, this.handle?.x, this.handle?.y, this.grip, this.end, this.toggle].join()) return
    this.showCursor()
    this.view.repaint('overlay')
  }

  private showCursor() {
    const g = this.gesture
    const sideways = (grip: Edges, angle: number) => {
      const base = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 }[grip]
      return ['ns', 'nesw', 'ew', 'nwse'][Math.round((base + angle) / 45) % 4] + '-resize'
    }
    const grip = g?.kind === 'resize' ? g.grip : g ? undefined : this.grip
    this.canvas.style.cursor =
      g?.kind === 'pan' || g?.kind === 'turn' || g?.kind === 'rewire'
        ? 'grabbing'
        : g?.kind === 'move'
          ? g.copy
            ? 'copy'
            : 'move'
          : !g && (this.space || this.tool === 'hand')
            ? 'grab'
            : grip === 'turn' || (!g && this.end)
              ? 'grab'
              : !g && this.toggle
                ? 'pointer'
                : this.tool === 'text'
                  ? 'text'
                  : grip
                    ? sideways(grip, this.frameOf(this.shown)?.angle ?? 0)
                    : this.tool !== 'select' || this.handle || g?.kind === 'connect'
                      ? 'crosshair'
                      : this.hover
                        ? 'move'
                        : 'default'
  }

  // ─ 누르고, 끌고, 놓기 ─────────────────────────────

  /** 그룹이나 영역을 고르면 안에 든 박스를 모두 옮긴다. 벤 다이어그램의 원은 그 원에만 속한 항목을 데리고 간다. */
  private nodesIn(ids: Iterable<string>): Node[] {
    const { groups } = this.sync.doc
    const wanted = new Set(ids)
    const areas = [...wanted].some(zoneOf) ? this.zones.filter((z) => wanted.has(z.id)) : []
    return stacked({ ...this.sync.doc, nodes: foldingOf(this.sync.doc).nodes }).filter((n) => {
      if (wanted.has(n.id) || (n.in?.length && n.in.every((id) => wanted.has(id))) || areas.some((z) => within(middle(boxOf(n)), z.bounds))) return true
      for (let g = n.group; g; g = groups[g]?.parent) if (wanted.has(g)) return true
      return false
    })
  }
  private withLinks = (nodes: Node[]) => [...nodes, ...this.linksAmong(nodes)].map((x) => x.id)
  private linksAmong(nodes: Node[]): Edge[] {
    const ids = new Set(nodes.map((n) => n.id))
    return Object.values(this.sync.doc.edges)
      .filter((e) => ids.has(e.from) && ids.has(e.to))
      .sort((a, b) => (a.step ?? 0) - (b.step ?? 0))
  }
  private sectionsAmong(nodes: Node[]): Group[] {
    const { doc } = this.sync
    const left = new Set(
      Object.values(doc.nodes)
        .filter((n) => !nodes.includes(n))
        .map((n) => sectionOf(doc, n)),
    )
    const whole = new Set(nodes.map((n) => sectionOf(doc, n)).filter((key) => key && !left.has(key)))
    // 카드를 복사하면 카드가 하나 더 생겨야 한다. 안의 것만 복사하면 원래 카드 속에 숨는다.
    return Object.values(doc.groups).filter((g) => whole.has(sectionOfGroup(doc, g.id)) || this.selection.has(standIn(doc, g.id)))
  }

  private startMove(start: Point, keys = false): Gesture | undefined {
    const nodes = this.nodesIn(this.selection)
    const zones = this.zones.filter((z) => this.selection.has(z.id)).map(({ id, bounds: box }) => ({ id, box }))
    if (!nodes.length && !zones.length) return
    const boxes = this.view.scene.shapes.filter((s) => s.kind === 'group' && !isCard(this.shown, s.id)).map(({ id, bounds }) => ({ id, bounds }))
    return {
      kind: 'move',
      nodes,
      zones,
      edges: this.linksAmong(nodes),
      groups: this.sectionsAmong(nodes),
      start,
      boxes,
      whole: zones.length > 0 || [...this.selection].some((id) => this.sync.doc.groups[id]),
      keys,
      copy: false,
      ids: new Map(),
    }
  }

  private down(e: PointerEvent) {
    this.settle()
    const p = this.pointer
    const pan = () => void (this.gesture = { kind: 'pan', last: this.at })
    if (e.button === 1) return pan()
    if (e.button !== 0) return
    if (this.space || this.tool === 'hand') return pan()
    this.point(p)
    const { tool } = this
    if (tool === 'arrow') {
      const from = this.dock(p)
      if (from) this.gesture = { kind: 'connect', id: crypto.randomUUID(), from: from.id, at: p }
      return
    }
    if (tool === 'eraser') {
      this.gesture = { kind: 'erase', ids: new Set(), last: this.at }
      return this.track()
    }
    if (tool !== 'select') return void (this.gesture = { kind: 'draw', shape: tool, id: crypto.randomUUID(), start: this.snap(p) })

    const toggle = this.toggleAt(p)
    if (toggle) return this.fold(toggle)
    const linked = Object.values(this.shown.nodes).find((n) => n.link && within(p, this.badgeOf(n)))
    if (linked) return void window.open(linked.link, '_blank', 'noopener')
    const end = this.end && this.sync.doc.edges[this.selected!]
    if (end) return void (this.gesture = { kind: 'rewire', edge: end, end: this.end!, at: p })
    const grip = this.gripAt(p, e.pointerType === 'touch')
    const frame = this.frameOf(this.shown)
    if (grip && frame) {
      const { nodes } = this.picked
      if (grip === 'turn') this.gesture = { kind: 'turn', node: nodes[0]!, frame }
      else {
        const q = spin(p, middle(frame), -frame.angle)
        const edge = { x: grip.includes('w') ? frame.x : frame.x + frame.w, y: grip.includes('n') ? frame.y : frame.y + frame.h }
        this.gesture = { kind: 'resize', grip, nodes, zone: zoneOf(this.selected), frame, hold: { x: q.x - edge.x, y: q.y - edge.y } }
      }
      return
    }
    if (this.handle) return void (this.gesture = { kind: 'connect', id: crypto.randomUUID(), from: this.hover!, at: p })
    const hit = this.hit(p)
    const marquee = () => void (this.gesture = { kind: 'marquee', start: p, at: p, base: e.shiftKey ? [...this.selection] : [], under: hit ?? this.areaAt(p) })
    // 도형이 빽빽한 곳에서도 Cmd(Ctrl)를 누르면 도형을 옮기지 않고 범위를 고른다.
    if (hit && this.mods.cmd) return marquee()
    if (!hit) {
      if (!e.shiftKey) this.select()
      // 손가락으로는 화면을 끄는 것이 자연스럽다. 마우스로 빈 곳을 끌면 여러 개를 고른다.
      return e.pointerType === 'touch' ? pan() : marquee()
    }
    if (e.shiftKey) {
      const next = new Set(this.selection)
      if (!next.delete(hit)) next.add(hit)
      return this.select(...next)
    }
    if (!this.selection.has(hit)) this.select(hit)
    const message = this.sync.doc.edges[hit]
    if (message && this.selection.size === 1 && messagesWith(this.shown, message)) return void (this.gesture = { kind: 'order', edge: message })
    this.gesture = this.startMove(p)
  }

  private lastCursor = 0
  /** 지금의 마우스 위치와 누른 키로 하던 동작을 다시 계산한다. */
  private track() {
    const g = this.gesture
    if (!g) return
    const p = this.pointer
    const { shift, alt, cmd } = this.mods
    const moved = Math.hypot(this.at.x - this.pressed.x, this.at.y - this.pressed.y) >= 4
    this.guides = {}
    if (g.kind === 'grow') return
    if (g.kind === 'order') {
      const all = messagesWith(this.shown, g.edge)!
      const others = all.filter((m) => m.edge.id !== g.edge.id)
      const now = all[all.findIndex((m) => m.edge.id === g.edge.id) - 1]?.edge.id ?? null
      const after = moved || g.after !== undefined ? (others.findLast((m) => m.y < p.y)?.edge.id ?? null) : now
      const next = after === now ? undefined : after
      if (next !== g.after) {
        g.after = next
        this.preview()
      }
      return
    }
    if (g.kind === 'erase') {
      // 빠르게 문질러도 지나온 자리를 건너뛰지 않는다.
      const far = Math.hypot(this.at.x - g.last.x, this.at.y - g.last.y)
      const before = g.ids.size
      for (let d = Math.min(4, far); ; d += 4) {
        const k = far ? Math.min(1, d / far) : 1
        const id = this.hit(this.view.toWorld(g.last.x + (this.at.x - g.last.x) * k, g.last.y + (this.at.y - g.last.y) * k))
        // 도형을 지우다 배경의 영역까지 지우지 않게 한다.
        if (id && !zoneOf(id)) g.ids.add(id)
        if (k === 1) break
      }
      g.last = this.at
      if (g.ids.size !== before) this.preview()
      return
    }
    if (g.kind === 'pan') {
      this.view.pan(g.last.x - this.at.x, g.last.y - this.at.y)
      g.last = this.at
      return
    }
    if (g.kind === 'marquee') {
      g.at = p
      const area = { x: Math.min(p.x, g.start.x), y: Math.min(p.y, g.start.y), w: Math.abs(p.x - g.start.x), h: Math.abs(p.y - g.start.y) }
      const caught = Object.values(this.shown.nodes).filter((n) => {
        const b = boxOf(n)
        return b.x >= area.x && b.y >= area.y && b.x + b.w <= area.x + area.w && b.y + b.h <= area.y + area.h
      })
      const areas = this.zones.filter(({ bounds: b }) => b.x >= area.x && b.y >= area.y && b.x + b.w <= area.x + area.w && b.y + b.h <= area.y + area.h)
      return this.select(...g.base, ...this.withLinks(caught), ...areas.map((z) => z.id))
    }
    if (g.kind === 'connect' || g.kind === 'rewire') {
      const was = g.over
      const other = g.kind === 'connect' ? g.from : g.edge[g.end === 'from' ? 'to' : 'from']
      const over = this.dock(p)?.id
      g.at = p
      g.over = over === other ? undefined : over
      // 이어질 도형이 바뀔 때만 실제 경로를 다시 계산한다. 떼어 낸 화살표는 원래 자리에서 숨긴다.
      return g.over !== was || (g.kind === 'rewire' && !g.over && this.view.doc?.edges[g.edge.id]) ? this.preview() : this.view.repaint('overlay')
    }
    if (g.kind === 'draw') {
      if (g.shape === 'text') return
      if (!moved && !g.box) return
      const q = this.snap(p)
      let [dx, dy] = [q.x - g.start.x, q.y - g.start.y]
      // Shift는 가로와 세로를 같게, Alt는 누른 자리를 가운데로 삼는다.
      if (shift) {
        const side = Math.max(Math.abs(dx), Math.abs(dy))
        ;[dx, dy] = [side * (dx < 0 ? -1 : 1), side * (dy < 0 ? -1 : 1)]
      }
      const [w, h] = [Math.max(MIN, Math.abs(dx) * (alt ? 2 : 1)), Math.max(MIN, Math.abs(dy) * (alt ? 2 : 1))]
      const [x, y] = alt ? [g.start.x - w / 2, g.start.y - h / 2] : [dx < 0 ? g.start.x - w : g.start.x, dy < 0 ? g.start.y - h : g.start.y]
      g.box = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
    } else if (g.kind === 'resize') {
      if (!moved && !g.next) return
      g.next = this.resized(g, p)
    } else if (g.kind === 'turn') {
      const c = middle(g.frame)
      const angle = (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI + 90
      const square = Math.round(angle / 90) * 90
      // Shift를 누르면 15도씩, 그냥 돌리면 반듯한 각도 근처에서만 붙는다.
      g.angle = shift ? Math.round(angle / 15) * 15 : !cmd && Math.abs(angle - square) < 3 ? square : Math.round(angle)
    } else {
      if (g.keys || (!g.by && !moved)) return // 클릭하다 손이 조금 떨린 것은 이동으로 보지 않는다.
      g.copy = alt
      let by = { x: p.x - g.start.x, y: p.y - g.start.y }
      // Shift를 누르면 더 많이 움직인 방향으로만 옮긴다.
      const lock = shift ? (Math.abs(by.x) >= Math.abs(by.y) ? 'y' : 'x') : undefined
      if (lock) by = { ...by, [lock]: 0 }
      by = this.align(g.nodes, [...g.nodes.map(boxOf), ...g.zones.map((z) => z.box)], by, lock)
      this.moveBy(g, by)
    }
    this.showCursor()
    this.preview()
  }

  private moveBy(g: Gesture & { kind: 'move' }, by: Point) {
    g.by = { x: Math.round(by.x), y: Math.round(by.y) }
    // 박스를 그룹 안에 놓으면 그 그룹에 들어가고, 밖에 놓으면 나온다. 어디에 들어갈지 미리 보여 준다.
    if (g.whole) return
    const c = middle(boxOf(g.nodes[0]!))
    g.into = g.boxes.findLast((b) => within({ x: c.x + g.by!.x, y: c.y + g.by!.y }, b.bounds))?.id
  }

  /** 맞은편 변(Alt를 누르면 가운데)을 고정하고 크기를 바꾼다. 기울어진 도형은 기울어진 방향 그대로 늘린다. */
  private resized(g: Gesture & { kind: 'resize' }, p: Point): Frame {
    const { frame: f, grip } = g
    const { shift, alt } = this.mods
    const c = middle(f)
    const at = f.angle ? p : this.snap({ x: p.x - g.hold.x, y: p.y - g.hold.y }, g.nodes, grip)
    const q = f.angle ? spin(at, c, -f.angle) : at
    // 글자는 모서리를 끌면 커지고, 옆을 끌면 줄이 바뀐다.
    const keep = shift || (g.nodes[0]?.shape === 'text' && g.nodes.length === 1 && grip !== 'e' && grip !== 'w')
    const target = f.angle ? { x: q.x - g.hold.x, y: q.y - g.hold.y } : q
    const [sx, sy] = [grip.includes('e') ? 1 : grip.includes('w') ? -1 : 0, grip.includes('s') ? 1 : grip.includes('n') ? -1 : 0]
    const both = alt ? 2 : 1
    const fixed = { x: alt ? c.x : c.x - (sx * f.w) / 2, y: alt ? c.y : c.y - (sy * f.h) / 2 }
    let w = sx ? Math.max(MIN, (target.x - fixed.x) * sx * both) : f.w
    let h = sy ? Math.max(MIN, (target.y - fixed.y) * sy * both) : f.h
    // 기울어진 도형이 섞여 있으면 비율을 지켜야 모양이 찌그러지지 않는다.
    if (keep || (g.nodes.length > 1 && g.nodes.some((n) => (n.angle ?? 0) % 90))) {
      const k = sx && sy ? Math.max(w / f.w, h / f.h) : sx ? w / f.w : h / f.h
      ;[w, h] = [f.w * k, f.h * k]
    }
    ;[w, h] = [Math.round(w), Math.round(h)]
    const local = { x: alt ? c.x : fixed.x + (sx * w) / 2, y: alt ? c.y : fixed.y + (sy * h) / 2 }
    const world = spin(local, c, f.angle)
    return { x: world.x - w / 2, y: world.y - h / 2, w, h, angle: f.angle }
  }

  /** 다른 도형의 변이나 가운데와 거의 맞으면 정확히 맞춘다. Cmd(Ctrl)를 누르면 끈다. */
  private lines(axis: 'x' | 'y', skip: Node[]) {
    const ids = new Set(skip.map((n) => standIn(this.sync.doc, n.id)))
    return Object.values(this.shown.nodes).flatMap((n) => {
      if (ids.has(n.id)) return []
      const b = boxOf(n)
      return axis === 'x' ? [b.x + b.w / 2, b.x, b.x + b.w] : [b.y + b.h / 2, b.y, b.y + b.h]
    })
  }
  private get reach() {
    return this.mods.cmd ? 0 : 7 / this.view.camera.zoom
  }
  private align(nodes: Node[], boxes: Box[], by: Point, lock?: 'x' | 'y'): Point {
    const b = around(boxes)
    const out = { ...by }
    for (const axis of ['x', 'y'] as const) {
      const size = axis === 'x' ? b.w : b.h
      let best = this.reach
      if (axis === lock || !best) continue
      const others = this.lines(axis, nodes)
      for (const own of [size / 2, 0, size]) {
        const want = b[axis] + by[axis] + own
        for (const line of others) {
          if (Math.abs(line - want) >= best) continue
          best = Math.abs(line - want)
          out[axis] = line - own - b[axis]
          this.guides[axis] = line
        }
      }
    }
    return out
  }
  private snap(p: Point, skip: Node[] = [], grip: string = 'ns ew'): Point {
    const out = { ...p }
    for (const axis of ['x', 'y'] as const) {
      if (!(axis === 'x' ? /[ew]/ : /[ns]/).test(grip)) continue
      let best = this.reach
      if (best) for (const line of this.lines(axis, skip)) if (Math.abs(line - p[axis]) < best) [best, out[axis], this.guides[axis]] = [Math.abs(line - p[axis]), line, line]
    }
    return out
  }

  /** 하던 동작을 명령으로 옮긴다. 미리보기와 실제 반영이 같은 명령을 쓴다. */
  private commandsFor(g: Gesture | undefined, final: boolean): Command[] {
    if (g?.kind === 'draw' && g.box) return [{ type: 'draw_node', id: g.id, label: '', shape: g.shape, ...this.look, ...g.box }]
    if (g?.kind === 'turn' && g.angle !== undefined) return [{ type: 'resize_node', id: g.node.id, x: g.node.x, y: g.node.y, ...sizeOf(g.node), angle: g.angle }]
    if (g?.kind === 'resize' && g.next) {
      const { frame: f, next } = g
      if (g.zone) return [{ type: 'set_zone', id: g.zone, box: { x: next.x, y: next.y, w: next.w, h: next.h } }]
      if (g.nodes.length === 1) return [{ type: 'resize_node', id: g.nodes[0]!.id, x: next.x, y: next.y, w: next.w, h: next.h }]
      const [kx, ky] = [next.w / f.w, next.h / f.h]
      return g.nodes.map((n) => {
        const size = sizeOf(n)
        // 옆으로 누운 도형은 가로와 세로가 바뀌어 있다.
        const [w, h] = (n.angle ?? 0) % 180 ? [size.w * ky, size.h * kx] : [size.w * kx, size.h * ky]
        const c = { x: next.x + (n.x + size.w / 2 - f.x) * kx, y: next.y + (n.y + size.h / 2 - f.y) * ky }
        return { type: 'resize_node', id: n.id, x: Math.round(c.x - w / 2), y: Math.round(c.y - h / 2), w: Math.max(8, Math.round(w)), h: Math.max(8, Math.round(h)) }
      })
    }
    if (g?.kind === 'connect')
      return g.over
        ? [
            { type: 'connect', id: g.id, from: g.from, to: g.over },
            { type: 'style', id: g.id, ...this.look },
          ]
        : []
    if (g?.kind === 'rewire') {
      if (g.over) return g.over === g.edge[g.end] ? [] : [{ type: 'update_edge', id: g.edge.id, [g.end]: g.over }]
      return final ? [] : [{ type: 'remove', id: g.edge.id }]
    }
    if (g?.kind === 'erase') return final ? this.removal(g.ids) : [...g.ids].flatMap((id): Command[] => (this.sync.doc.groups[id] ? [] : [{ type: 'style', id, opacity: 20 }]))
    if (g?.kind === 'grow') return this.branches(g, final)
    if (g?.kind === 'order') return g.after === undefined ? [] : [{ type: 'update_edge', id: g.edge.id, after: g.after }]
    if (g?.kind !== 'move' || !g.by) return []
    const { by } = g
    if (g.copy) return cloneOf(g, by, g.ids, this.sync.doc)
    const zones = g.zones.map(({ id, box }): Command => ({ type: 'set_zone', id: zoneOf(id)!, box: { ...box, x: Math.round(box.x + by.x), y: Math.round(box.y + by.y) } }))
    // 구역에 속한 것은 빈 곳에 놓아도 그 구역에 남는다. 그래야 옮긴 뒤에도 같은 그림으로 배치된다.
    const homeOf = (n: Node) => g.into ?? sectionOf(this.sync.doc, n)
    return zones.concat(
      g.nodes.flatMap((n): Command[] => [
        { type: 'move_node', id: n.id, x: Math.round(n.x + by.x), y: Math.round(n.y + by.y) },
        // 끄는 동안에는 소속을 바꾸지 않는다. 테두리가 마우스를 따라 출렁이지 않게 하기 위해서다.
        ...(final && g.boxes.length && !g.whole && n.group !== homeOf(n) ? [{ type: 'update_node', id: n.id, group: homeOf(n) ?? null } as Command] : []),
      ]),
    )
  }
  private preview() {
    const commands = this.commandsFor(this.gesture, false)
    if (commands.length) this.show(...commands)
    else this.view.show(this.sync.doc, !this.gesture)
    this.view.repaint('overlay')
  }
  /** 저장하지 않고 화면에만 보여 준다. 색을 고르거나 불투명도를 끄는 동안 쓴다. */
  show(...commands: Command[]) {
    const { doc, self } = this.sync
    const next = execute(doc, unfoldedMoves(doc, commands), self)
    foldingOf(next, doc)
    this.view.show(next)
  }

  private up() {
    const g = this.gesture
    if (!g) return
    const commands = this.commandsFor(g, true)
    this.gesture = undefined
    this.guides = {}
    if (commands.length) this.run(...commands)
    if (g.kind === 'draw') {
      const center = this.pointer
      if (!this.locked) this.setTool('select')
      if (g.box) this.select(g.id)
      else if (g.shape !== 'text') this.onDraw(center, g.shape, { keepEmpty: true })
      else {
        // 도형을 누르면 그 도형의 글자를 쓴다.
        const on = this.nodeAt(center)
        if (on) this.onEdit(on.id)
        else this.onText(center)
      }
    } else if (g.kind === 'move' && g.copy && g.by) this.select(...g.nodes.map((n) => g.ids.get(n.id)!))
    else if (g.kind === 'marquee' && g.under && Math.hypot(this.at.x - this.pressed.x, this.at.y - this.pressed.y) < 4) this.select(...g.base, g.under)
    else if (g.kind === 'connect') {
      if (this.tool === 'arrow' && !this.locked) this.setTool('select')
      const from = this.shown.nodes[g.from]!
      if (g.over) this.select(g.id)
      // 빈 곳에 놓으면 그 자리에 새 박스를 만들어 잇는다.
      else if (!within(g.at, boxOf(from), 40)) this.onDraw(g.at, boxy(from), { from: g.from })
    } else if (g.kind === 'grow') this.select(g.ids[0]!.node)
    else if ((g.kind === 'rewire' || g.kind === 'erase') && !commands.length) this.view.show(this.sync.doc)
    this.point(this.pointer)
    this.showCursor()
    this.onChange()
    this.view.repaint('overlay')
  }

  // ─ 키보드로 하는 일 ─────────────────────────────

  private nudge(dx: number, dy: number) {
    const g = this.gesture ?? (this.gesture = this.startMove({ x: 0, y: 0 }, true))
    if (g?.kind !== 'move' || !g.keys) return
    this.moveBy(g, { x: (g.by?.x ?? 0) + dx, y: (g.by?.y ?? 0) + dy })
    this.preview()
  }
  private settle() {
    if (this.gesture?.kind === 'grow' || (this.gesture?.kind === 'move' && this.gesture.keys)) this.up()
  }
  /** 도형을 지우면 선도 함께 사라지므로 선부터 지운다. 카드는 한 덩어리로 보이므로 안에 든 것까지 지운다. */
  removal(picked: Iterable<string>): Command[] {
    const { edges, groups } = this.sync.doc
    const ids = [...picked].flatMap((id) =>
      groups[id]?.folded ? [...this.nodesIn([id]).map((n) => n.id), ...Object.keys(groups).filter((g) => g !== id && standIn(this.sync.doc, g) === id), id] : [id],
    )
    return ids.sort((a, b) => Number(Boolean(edges[b])) - Number(Boolean(edges[a]))).map((id) => (zoneOf(id) ? { type: 'set_zone', id: zoneOf(id)!, hidden: true } : { type: 'remove', id }))
  }

  /** Cmd(Ctrl)를 누른 채 방향키를 거듭 누르면 가지가 늘어나고, 손을 떼면 한 번에 반영한다. */
  private grow(way: [number, number]) {
    const from = this.shown.nodes[this.selected ?? '']
    if (!from || (this.gesture && this.gesture.kind !== 'grow')) return
    const was = this.gesture?.way.join() === way.join() ? this.gesture.ids : []
    const g: Gesture = { kind: 'grow', from, way, ids: [...was, { node: crypto.randomUUID(), edge: crypto.randomUUID() }] }
    this.gesture = g
    this.preview()
    this.view.reveal(around(g.ids.map(({ node }) => boxOf(visible(this.view.doc!).nodes[node]!))))
    this.onChange()
  }
  /** 고른 도형 옆에 같은 모양을 나란히 만들어 잇는 명령. 다른 도형과 겹치지 않는 자리를 찾는다. */
  private branches({ from, way: [dx, dy], ids }: Gesture & { kind: 'grow' }, final: boolean): Command[] {
    const shape = boxy(from)
    const size = from.shape === 'text' ? PRESET.rect : sizeOf(from)
    const [b, c] = [boxOf(from), middle(boxOf(from))]
    const [stepX, stepY] = [size.w + 32, size.h + 32]
    const others = Object.values(this.shown.nodes)
      .filter((n) => !hollow(n) || !insideNode(n, [c.x, c.y]) || n.id === from.id)
      .map(boxOf)
    const spots = (shift: number) =>
      ids.map((_, i) => {
        const aside = i - (ids.length - 1) / 2 + shift
        const x = dx ? c.x + dx * (b.w / 2 + 96 + size.w / 2) : c.x + aside * stepX
        const y = dy ? c.y + dy * (b.h / 2 + 64 + size.h / 2) : c.y + aside * stepY
        return { x: Math.round(x - size.w / 2), y: Math.round(y - size.h / 2) }
      })
    let at = spots(0)
    for (let i = 1; at.some((p) => others.some((o) => touching({ ...p, ...size }, o, 8))); i++) at = spots(i % 2 ? (i + 1) / 2 : -i / 2)
    const faint = final ? {} : { opacity: 40 }
    return ids.flatMap(({ node, edge }, i): Command[] => [
      { type: 'draw_node', id: node, label: '', shape, ...lookOf(from), ...faint, ...at[i]!, w: size.w, h: size.h, ...(from.group && { group: from.group }) },
      { type: 'connect', id: edge, from: from.id, to: node },
      ...(final ? [] : [{ type: 'style', id: edge, ...faint } as Command]),
    ])
  }
  /** 그 방향에 있는 도형으로 선택을 옮긴다. 선으로 이어진 것을 먼저 고른다. */
  private walk([dx, dy]: [number, number]) {
    const { nodes, edges } = this.shown
    const from = nodes[this.selected ?? '']
    if (!from) return
    const linked = new Set(Object.values(edges).flatMap((e) => (e.from === from.id ? [e.to] : e.to === from.id ? [e.from] : [])))
    const c = middle(boxOf(from))
    const ahead = Object.values(nodes).flatMap((n) => {
      const p = middle(boxOf(n))
      const [along, aside] = dx ? [(p.x - c.x) * dx, Math.abs(p.y - c.y)] : [(p.y - c.y) * dy, Math.abs(p.x - c.x)]
      return along > 1 && (linked.has(n.id) || aside < along) ? [{ n, far: along + aside * 2 + (linked.has(n.id) ? 0 : 1e6) }] : []
    })
    const next = ahead.sort((a, b) => a.far - b.far)[0]?.n
    if (!next) return
    this.select(next.id)
    this.view.reveal(boxOf(next))
  }

  copy(): Clip | undefined {
    const nodes = this.nodesIn(this.selection)
    return nodes.length ? { nodes, edges: this.linksAmong(nodes), groups: this.sectionsAmong(nodes) } : undefined
  }
  /** 붙여넣을 자리. 마우스가 화면 밖에 있으면 화면 가운데다. */
  get spot(): Point {
    return this.view.has(this.at) ? this.pointer : this.view.toWorld(this.view.size.w / 2, this.view.size.h / 2)
  }
  /** 마우스가 있는 자리에 붙인다. 바로 복제할 때는 옆에 살짝 비켜 놓는다. */
  paste(clip: Clip, beside = false) {
    const ids = new Map<string, string>()
    const c = middle(around(clip.nodes.map(boxOf)))
    const p = this.spot
    this.run(...cloneOf(clip, beside ? { x: 24, y: 24 } : { x: p.x - c.x, y: p.y - c.y }, ids, this.sync.doc))
    this.select(...clip.nodes.flatMap((n) => ids.get(n.id) ?? []).filter((id) => this.sync.doc.nodes[id]))
  }

  run(...commands: Command[]) {
    try {
      this.sync.submit(...unfoldedMoves(this.sync.doc, commands))
    } catch (error) {
      console.warn(error)
      this.view.show(this.sync.doc)
    }
  }

  // ─ 선택 표시 그리기 ─────────────────────────────

  paint = (ctx: CanvasRenderingContext2D): boolean => {
    const doc = visible(this.view.doc!)
    const isNode = (id: string) => Boolean(doc.nodes[id]) && !isCard(doc, id)
    const px = 1 / this.view.camera.zoom
    const now = performance.now()
    const g = this.gesture
    const ring = (n: Box, color: string, gap: number, width: number) => {
      ctx.strokeStyle = color
      ctx.lineWidth = width * px
      ctx.beginPath()
      ctx.roundRect(n.x - gap * px, n.y - gap * px, n.w + gap * 2 * px, n.h + gap * 2 * px, 3 * px)
      ctx.stroke()
    }
    // 전환 중에는 테두리도 박스와 함께 움직인다.
    const shift = (id: string) => this.view.poseOf({ id, kind: 'node' }) ?? { dx: 0, dy: 0 }
    const outlined = (f: Frame, paint: () => void) => {
      const c = middle(f)
      ctx.save()
      ctx.translate(c.x, c.y)
      ctx.rotate((f.angle * Math.PI) / 180)
      ctx.translate(-c.x, -c.y)
      paint()
      ctx.restore()
    }
    const ringNode = (id: string, color: string, gap: number, width: number) => {
      const f = this.frameOf(doc, [id])!
      const { dx, dy } = shift(id)
      const at = { ...f, x: f.x + dx, y: f.y + dy }
      outlined(at, () => ring(at, color, gap, width))
    }
    const groupBox = (id: string) => this.view.scene.shapes.find((s) => (s.kind === 'group' || s.kind === 'zone') && s.id === id)?.bounds
    const trace = (id: string, color: string) => {
      const shape = this.view.scene.shapes.find((s) => s.kind === 'edge' && s.id === id)
      ctx.strokeStyle = color
      ctx.lineWidth = 4 * px
      for (const p of shape?.prims ?? []) if (p.kind === 'path' && p.stroke) ctx.stroke(pathOf(p))
    }
    const dot = (p: Point, r: number, active = false) => {
      ctx.beginPath()
      ctx.arc(p.x, p.y, r * px, 0, Math.PI * 2)
      ctx.fillStyle = active ? SELECT : '#fff'
      ctx.strokeStyle = SELECT
      ctx.lineWidth = 1.5 * px
      ctx.fill()
      ctx.stroke()
    }

    for (const [id, until] of this.flashes) {
      const left = (until - now) / FLASH_MS
      if (left <= 0) {
        this.flashes.delete(id)
        continue
      }
      ctx.globalAlpha = calm.matches ? 0.6 : left
      if (isNode(id)) ringNode(id, this.view.scene.theme.color.accent, 5, 2.5)
      else if (isCard(doc, id)) ring(groupBox(id)!, this.view.scene.theme.color.accent, 5, 2.5)
      else if (doc.edges[id]) trace(id, this.view.scene.theme.color.accent)
    }
    ctx.globalAlpha = 1

    for (const n of Object.values(doc.nodes)) {
      if (!n.link) continue
      const b = this.badgeOf(n)
      const c = middle(b)
      dot(c, 9)
      ctx.beginPath()
      ctx.moveTo(c.x - 3 * px, c.y + 3 * px)
      ctx.lineTo(c.x + 3 * px, c.y - 3 * px)
      ctx.moveTo(c.x - 1.5 * px, c.y - 3 * px)
      ctx.lineTo(c.x + 3 * px, c.y - 3 * px)
      ctx.lineTo(c.x + 3 * px, c.y + 1.5 * px)
      ctx.stroke()
    }

    if (this.hover && !g && !this.selection.has(this.hover)) {
      ctx.globalAlpha = 0.45
      const box = groupBox(this.hover)
      if (isNode(this.hover)) ringNode(this.hover, SELECT, 3, 1)
      else if (box) ring(box, SELECT, 3, 1)
      else if (doc.edges[this.hover]) trace(this.hover, SELECT)
      ctx.globalAlpha = 1
    }

    const chosen = g?.kind === 'move' && g.copy ? g.nodes.map((n) => g.ids.get(n.id)!) : g?.kind === 'draw' ? [g.id] : [...this.selection]
    const nodes = chosen.filter(isNode)
    for (const id of chosen) {
      const box = isNode(id) ? undefined : groupBox(id)
      if (nodes.length > 1 && isNode(id)) ringNode(id, SELECT, 2, 1)
      else if (box) (zoneOf(id) && this.selected) || ring(box, SELECT, 4, 1.5)
      else if (doc.edges[id]) {
        ctx.globalAlpha = 0.35
        trace(id, SELECT)
        ctx.globalAlpha = 1
      }
    }
    // 글자를 쓰는 동안에는 입력창이 그 자리를 대신한다.
    const single = zoneOf(this.selected) && !(g?.kind === 'move' && g.copy)
    const frame = single ? this.frameOf(doc) : this.picked.zones.length || (this.typing && nodes.some((id) => doc.nodes[id]!.shape === 'text')) ? undefined : this.frameOf(doc, nodes)
    if (frame) {
      const { dx, dy } = nodes.length === 1 ? shift(nodes[0]!) : { dx: 0, dy: 0 }
      const at = { ...frame, x: frame.x + dx, y: frame.y + dy }
      if (nodes.length > 1) ctx.setLineDash([4 * px, 4 * px])
      outlined(at, () => ring(at, SELECT, 5, 1.2))
      ctx.setLineDash([])
      if (!g && !this.typing && this.tool === 'select' && !this.picked.groups.length) {
        for (const [grip, p] of this.gripsOf(at)) {
          if (grip === 'turn') dot(p, 5, this.grip === 'turn')
          else {
            const r = 4.5 * px
            const here = { x: p.x - r, y: p.y - r, w: r * 2, h: r * 2, angle: frame.angle }
            outlined(here, () => {
              ctx.beginPath()
              ctx.roundRect(here.x, here.y, here.w, here.h, 2.5 * px)
              ctx.fillStyle = this.grip === grip ? SELECT : '#fff'
              ctx.strokeStyle = SELECT
              ctx.lineWidth = 1.5 * px
              ctx.fill()
              ctx.stroke()
            })
          }
        }
      }
      // 끄는 동안 크기와 각도를 숫자로 알려 준다.
      if (g?.kind === 'draw' || g?.kind === 'resize' || g?.kind === 'turn') {
        const b = nodes.length === 1 ? boxOf(doc.nodes[nodes[0]!]!) : frame
        const text = g.kind === 'turn' ? `${Math.round((frame.angle + 360) % 360)}°` : `${Math.round(frame.w)} × ${Math.round(frame.h)}`
        ctx.font = `600 ${11 * px}px 'Pretendard Variable', sans-serif`
        const w = ctx.measureText(text).width + 12 * px
        ctx.fillStyle = SELECT
        ctx.beginPath()
        ctx.roundRect(b.x + b.w / 2 - w / 2, b.y + b.h + 14 * px, w, 20 * px, 5 * px)
        ctx.fill()
        ctx.fillStyle = '#fff'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(text, b.x + b.w / 2, b.y + b.h + 24.5 * px)
        ctx.textAlign = 'start'
        ctx.textBaseline = 'alphabetic'
      }
    }

    const dotted = this.tool === 'select' && !g && !this.typing ? this.hover : undefined
    if (dotted && isNode(dotted)) for (const h of this.handlesOf(dotted)) dot(h, this.handle?.x === h.x && this.handle.y === h.y ? 6 : 3.5, this.handle?.x === h.x && this.handle.y === h.y)

    // 접기 단추는 그림의 내용이 아니므로 내보낸 이미지에는 넣지 않는다.
    if (!g && !this.typing)
      for (const { id, x, y, r } of this.toggles) {
        const { color } = this.view.scene.theme
        const active = this.toggle === id
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fillStyle = color.paper
        ctx.strokeStyle = active ? SELECT : color.line
        ctx.lineWidth = r / 7
        ctx.fill()
        ctx.stroke()
        ctx.strokeStyle = active ? SELECT : color.muted
        ctx.lineWidth = r / 5
        ctx.beginPath()
        ctx.moveTo(x - r * 0.45, y)
        ctx.lineTo(x + r * 0.45, y)
        if (isCard(doc, id)) (ctx.moveTo(x, y - r * 0.45), ctx.lineTo(x, y + r * 0.45))
        ctx.stroke()
      }
    if (g?.kind === 'move' && g.by) {
      const into = g.boxes.find((b) => b.id === g.into)
      if (into && g.nodes.some((n) => n.group !== g.into)) ring(into.bounds, SELECT, 0, 2)
    }
    if (this.guides.x !== undefined || this.guides.y !== undefined) {
      const a = this.view.toWorld(0, 0)
      const b = this.view.toWorld(this.view.size.w, this.view.size.h)
      ctx.strokeStyle = SELECT
      ctx.lineWidth = px
      ctx.setLineDash([4 * px, 4 * px])
      ctx.beginPath()
      if (this.guides.x !== undefined) (ctx.moveTo(this.guides.x, a.y), ctx.lineTo(this.guides.x, b.y))
      if (this.guides.y !== undefined) (ctx.moveTo(a.x, this.guides.y), ctx.lineTo(b.x, this.guides.y))
      ctx.stroke()
      ctx.setLineDash([])
    }
    if (g?.kind === 'marquee') {
      ctx.fillStyle = 'rgb(47 95 224 / 0.07)'
      ctx.strokeStyle = SELECT
      ctx.lineWidth = px
      ctx.beginPath()
      ctx.rect(g.start.x, g.start.y, g.at.x - g.start.x, g.at.y - g.start.y)
      ctx.fill()
      ctx.stroke()
    }
    if (g?.kind === 'connect' || g?.kind === 'rewire') {
      const fixed = g.kind === 'connect' ? g.from : g.edge[g.end === 'from' ? 'to' : 'from']
      const from = doc.nodes[fixed]!
      // 도형 위에서는 실제로 놓일 화살표가 그려져 있으므로 가리키는 도형만 표시한다.
      if (g.over) ringNode(g.over, SELECT, 4, 1.5)
      else {
        const start = this.portNear(fixed, g.at)
        const [a, b] = g.kind === 'rewire' && g.end === 'from' ? [g.at, start] : [start, g.at]
        const angle = Math.atan2(b.y - a.y, b.x - a.x)
        ctx.strokeStyle = SELECT
        ctx.lineWidth = 1.5 * px
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        for (const side of [-1, 1]) {
          ctx.moveTo(b.x, b.y)
          ctx.lineTo(b.x - Math.cos(angle + side * 0.5) * 10 * px, b.y - Math.sin(angle + side * 0.5) * 10 * px)
        }
        ctx.stroke()
        if (g.kind === 'connect' && !within(g.at, boxOf(from), 40)) {
          const { w, h } = PRESET[boxy(from)]
          ctx.setLineDash([4 * px, 4 * px])
          ring({ x: g.at.x - w / 2, y: g.at.y - h / 2, w, h }, SELECT, 0, 1)
          ctx.setLineDash([])
        }
      }
    }
    if (!g && !this.typing) for (const [end, p] of this.ends) dot(p, this.end === end ? 6.5 : 5, this.end === end)
    for (const c of this.cursors.values()) {
      ctx.fillStyle = '#555'
      ctx.beginPath()
      ctx.moveTo(c.x, c.y)
      ctx.lineTo(c.x + 4 * px, c.y + 14 * px)
      ctx.lineTo(c.x + 12 * px, c.y + 9 * px)
      ctx.fill()
      ctx.font = `${11 * px}px 'Pretendard Variable', sans-serif`
      ctx.fillText(c.name, c.x + 12 * px, c.y + 22 * px)
    }
    return this.flashes.size > 0
  }
}
export const presetOf = (shape: Boxy, center: Point): Box => {
  const { w, h } = PRESET[shape]
  return { x: Math.round(center.x - w / 2), y: Math.round(center.y - h / 2), w, h }
}
