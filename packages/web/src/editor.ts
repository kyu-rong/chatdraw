import { GROUP, boxOf, execute, insideNode, sizeOf, stacked, turn, type Box, type Change, type Command, type Doc, type Edge, type Look, type Node, type ShapeName } from '@any-draw/core'
import { pathOf } from './renderer.ts'
import type { SyncClient } from './sync.ts'
import { calm, type View } from './view.ts'

export type Tool = 'select' | 'hand' | 'arrow' | ShapeName
type Point = { x: number; y: number }
type Edges = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
type Grip = Edges | 'turn'
/** 고른 도형을 감싸는 네모. 하나만 골랐으면 도형과 함께 기울어진다. */
interface Frame extends Box {
  angle: number
}

type Gesture =
  | { kind: 'pan'; last: Point }
  | { kind: 'marquee'; start: Point; at: Point; base: string[]; under?: string }
  | { kind: 'connect'; from: string; at: Point; over?: string }
  | { kind: 'draw'; shape: ShapeName; id: string; start: Point; box?: Box }
  | { kind: 'resize'; grip: Edges; nodes: Node[]; frame: Frame; hold: Point; next?: Frame }
  | { kind: 'turn'; node: Node; frame: Frame; angle?: number }
  | { kind: 'move'; nodes: Node[]; edges: Edge[]; start: Point; by?: Point; boxes: { id: string; bounds: Box }[]; into?: string; whole: boolean; keys: boolean; copy: boolean; ids: Map<string, string> }

const SELECT = '#2f5fe0'
const FLASH_MS = 1600
const MIN = 16
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
/** 끌지 않고 누르기만 했을 때의 크기 */
const PRESET: Record<ShapeName, { w: number; h: number }> = { rect: { w: 176, h: 72 }, ellipse: { w: 176, h: 96 }, diamond: { w: 184, h: 120 } }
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
const LOOK = ['stroke', 'fill', 'weight', 'line', 'rough', 'corners', 'opacity'] as const
export const lookOf = (item: Look): Look => Object.fromEntries(LOOK.filter((k) => item[k] !== undefined).map((k) => [k, item[k]]))

export interface Clip {
  nodes: Node[]
  edges: Edge[]
}
/** 도형과 그 사이의 선을 새 id로 한 벌 더 그리는 명령 */
function cloneOf({ nodes, edges }: Clip, by: Point, ids: Map<string, string>, doc: Doc): Command[] {
  const idOf = (id: string) => ids.get(id) ?? ids.set(id, crypto.randomUUID()).get(id)!
  return [
    ...nodes.map(({ zone: _zone, pinned: _pinned, z: _z, group, ...n }): Command => ({ ...n, type: 'draw_node', id: idOf(n.id), x: Math.round(n.x + by.x), y: Math.round(n.y + by.y), ...(group && doc.groups[group] && { group }) })),
    ...edges.flatMap(({ from, to, label, dashed, emphasis, ...e }): Command[] => {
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
  onDraw = (_center: Point, _shape: ShapeName, _options: { from?: string; keepEmpty?: boolean }) => {}
  private gesture?: Gesture
  private hover?: string
  private handle?: Point
  private grip?: Grip
  private guides: { x?: number; y?: number } = {}
  private space = false
  /** 마지막 마우스 위치(화면 좌표)와 함께 누른 키 */
  private at: Point = { x: 0, y: 0 }
  private pressed: Point = { x: 0, y: 0 }
  private mods = { shift: false, alt: false, cmd: false }
  private flow?: string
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
      const hit = this.nodeAt(this.pointer)?.id ?? this.hit(this.pointer)
      if (hit) this.onEdit(hit)
      else this.onDraw(this.pointer, 'rect', {})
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
      else if (e.key.startsWith('Arrow')) this.settle()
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
        if (type === 'keyup' && (e.key === 'Meta' || e.key === 'Control')) this.flow = undefined
        if (!this.gesture) return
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
    const { nodes, edges, groups } = this.sync.doc
    const ids = [...this.selection]
    return { nodes: ids.flatMap((id) => nodes[id] ?? []), edges: ids.flatMap((id) => edges[id] ?? []), groups: ids.flatMap((id) => groups[id] ?? []) }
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
    this.selection = new Set(ids)
    this.onChange()
    this.view.repaint('overlay')
  }
  selectAll = () => this.select(...Object.keys(this.sync.doc.nodes))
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
    for (const id of this.selection) if (!doc.nodes[id] && !doc.edges[id] && !doc.groups[id]) this.selection.delete(id)
    const g = this.gesture
    const used = !g ? [] : g.kind === 'move' || g.kind === 'resize' ? g.nodes.map((n) => n.id) : g.kind === 'turn' ? [g.node.id] : g.kind === 'connect' ? [g.from] : []
    if (used.some((id) => !doc.nodes[id])) this.gesture = undefined
    this.preview()
    if (change?.actor.kind === 'agent') {
      const until = performance.now() + FLASH_MS
      for (const p of change.patches) if (p.op === 'put' || p.op === 'merge') this.flashes.set(p.id, until)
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
  private nodeAt(p: Point): Node | undefined {
    const under = stacked(this.sync.doc).filter((n) => insideNode(n, [p.x, p.y]))
    const area = (n: Node) => sizeOf(n).w * sizeOf(n).h
    return under.findLast((n) => n.fill !== 'none') ?? under.sort((a, b) => area(a) - area(b))[0]
  }
  /** 속이 빈 도형은 테두리와 글자를 눌러야 잡힌다. 안쪽을 누르면 뒤에 있는 것이 잡힌다. */
  private grabs(n: Node, p: Point): boolean {
    const at: [number, number] = [p.x, p.y]
    const near = 6 / this.view.camera.zoom
    if (n.fill !== 'none' || this.selection.has(n.id)) return insideNode(n, at)
    if (insideNode(n, at, near) && !insideNode(n, at, -near)) return true
    const { w, h } = sizeOf(n)
    const c = { x: n.x + w / 2, y: n.y + h / 2 }
    return Boolean(n.label || n.icon) && Math.abs(p.x - c.x) < Math.min(w / 2, 70) && Math.abs(p.y - c.y) < Math.min(h / 2, 24)
  }
  private hit(p: Point): string | undefined {
    const node = stacked(this.sync.doc).findLast((n) => this.grabs(n, p))
    if (node) return node.id
    const reach = 6 / this.view.camera.zoom
    scratch.lineWidth = reach * 2
    return this.view.scene.shapes.findLast(
      (s) =>
        (s.kind === 'edge' && within(p, s.bounds, reach) && s.prims.some((q) => q.kind === 'path' && (q.stroke ? scratch.isPointInStroke(pathOf(q), p.x, p.y) : scratch.isPointInPath(pathOf(q), p.x, p.y)))) ||
        (s.kind === 'group' && within(p, { ...s.bounds, h: GROUP.head })),
    )?.id
  }

  /** 박스 둘레의 연결점. 끌면 화살표가 된다. */
  private handlesOf(id: string): Point[] {
    const { x, y, w, h } = boxOf(this.sync.doc.nodes[id]!)
    const out = 14 / this.view.camera.zoom
    return [{ x: x - out, y: y + h / 2 }, { x: x + w + out, y: y + h / 2 }, { x: x + w / 2, y: y - out }, { x: x + w / 2, y: y + h + out }]
  }

  private frameOf(doc: Doc, ids: Iterable<string> = this.selection): Frame | undefined {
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
    const spots: [Grip, Point][] = [['nw', { x: l, y: t }], ['ne', { x: r, y: t }], ['se', { x: r, y: b }], ['sw', { x: l, y: b }]]
    if (this.picked.nodes.length === 1) spots.push(['turn', { x: c.x, y: t - 28 * px }])
    return spots.map(([g, p]) => [g, spin(p, c, f.angle)])
  }
  private gripAt(p: Point, touch = false): Grip | undefined {
    if (this.tool !== 'select' || this.picked.groups.length) return
    const f = this.frameOf(this.sync.doc)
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
    const was = [this.hover, this.handle?.x, this.handle?.y, this.grip].join()
    this.grip = p && this.gripAt(p)
    const connects = this.tool === 'select' || this.tool === 'arrow'
    // 연결점은 박스 바깥에 있으므로, 그쪽으로 옮겨 가는 동안에도 박스를 가리킨 것으로 본다.
    const near = p && this.hover && doc.nodes[this.hover] && within(p, boxOf(doc.nodes[this.hover]!), 24 * px) ? this.hover : undefined
    const over = p && connects && !this.grip ? (this.tool === 'arrow' ? this.nodeAt(p)?.id : this.hit(p)) : undefined
    this.hover = this.grip ? near : over && doc.nodes[over] ? over : connects ? (near ?? over) : undefined
    this.handle = p && !this.grip && this.tool === 'select' && this.hover && doc.nodes[this.hover] ? this.handlesOf(this.hover).find((h) => Math.hypot(h.x - p.x, h.y - p.y) < 10 * px) : undefined
    if (was === [this.hover, this.handle?.x, this.handle?.y, this.grip].join()) return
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
      g?.kind === 'pan' || g?.kind === 'turn' ? 'grabbing'
      : g?.kind === 'move' ? (g.copy ? 'copy' : 'move')
      : !g && (this.space || this.tool === 'hand') ? 'grab'
      : grip === 'turn' ? 'grab'
      : grip ? sideways(grip, this.frameOf(this.sync.doc)?.angle ?? 0)
      : this.tool !== 'select' || this.handle || g?.kind === 'connect' ? 'crosshair'
      : this.hover ? 'move'
      : 'default'
  }

  // ─ 누르고, 끌고, 놓기 ─────────────────────────────

  /** 그룹을 고르면 안에 든 박스를 모두 옮긴다. */
  private nodesIn(ids: Iterable<string>): Node[] {
    const { groups } = this.sync.doc
    const wanted = new Set(ids)
    return stacked(this.sync.doc).filter((n) => {
      if (wanted.has(n.id)) return true
      for (let g = n.group; g; g = groups[g]?.parent) if (wanted.has(g)) return true
      return false
    })
  }
  private linksAmong(nodes: Node[]): Edge[] {
    const ids = new Set(nodes.map((n) => n.id))
    return Object.values(this.sync.doc.edges).filter((e) => ids.has(e.from) && ids.has(e.to))
  }

  private startMove(start: Point, keys = false): Gesture | undefined {
    const nodes = this.nodesIn(this.selection)
    if (!nodes.length) return
    const boxes = this.view.scene.shapes.filter((s) => s.kind === 'group').map(({ id, bounds }) => ({ id, bounds }))
    return { kind: 'move', nodes, edges: this.linksAmong(nodes), start, boxes, whole: [...this.selection].some((id) => this.sync.doc.groups[id]), keys, copy: false, ids: new Map() }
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
      const from = this.nodeAt(p)
      if (from) this.gesture = { kind: 'connect', from: from.id, at: p }
      return
    }
    if (tool !== 'select') return void (this.gesture = { kind: 'draw', shape: tool, id: crypto.randomUUID(), start: this.snap(p) })

    const linked = Object.values(this.sync.doc.nodes).find((n) => n.link && within(p, this.badgeOf(n)))
    if (linked) return void window.open(linked.link, '_blank', 'noopener')
    const grip = this.gripAt(p, e.pointerType === 'touch')
    const frame = this.frameOf(this.sync.doc)
    if (grip && frame) {
      const { nodes } = this.picked
      if (grip === 'turn') this.gesture = { kind: 'turn', node: nodes[0]!, frame }
      else {
        const q = spin(p, middle(frame), -frame.angle)
        const edge = { x: grip.includes('w') ? frame.x : frame.x + frame.w, y: grip.includes('n') ? frame.y : frame.y + frame.h }
        this.gesture = { kind: 'resize', grip, nodes, frame, hold: { x: q.x - edge.x, y: q.y - edge.y } }
      }
      return
    }
    if (this.handle) return void (this.gesture = { kind: 'connect', from: this.hover!, at: p })
    const hit = this.hit(p)
    const marquee = () => void (this.gesture = { kind: 'marquee', start: p, at: p, base: e.shiftKey ? [...this.selection] : [], under: hit })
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
    if (g.kind === 'pan') {
      this.view.pan(g.last.x - this.at.x, g.last.y - this.at.y)
      g.last = this.at
      return
    }
    if (g.kind === 'marquee') {
      g.at = p
      const area = { x: Math.min(p.x, g.start.x), y: Math.min(p.y, g.start.y), w: Math.abs(p.x - g.start.x), h: Math.abs(p.y - g.start.y) }
      const caught = Object.values(this.sync.doc.nodes).filter((n) => {
        const b = boxOf(n)
        // 속이 빈 도형은 다른 것을 감싸는 데 쓰므로, 전부 들어왔을 때만 고른다.
        return n.fill === 'none' ? b.x >= area.x && b.y >= area.y && b.x + b.w <= area.x + area.w && b.y + b.h <= area.y + area.h : touching(b, area)
      })
      return this.select(...g.base, ...caught.map((n) => n.id))
    }
    if (g.kind === 'connect') {
      g.at = p
      const over = this.nodeAt(p)?.id
      g.over = over === g.from ? undefined : over
      return this.view.repaint('overlay')
    }
    if (g.kind === 'draw') {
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
      by = this.align(g.nodes, by, lock)
      this.moveBy(g, by)
    }
    this.showCursor()
    this.preview()
  }

  private moveBy(g: Gesture & { kind: 'move' }, by: Point) {
    g.by = { x: Math.round(by.x), y: Math.round(by.y) }
    // 박스를 그룹 안에 놓으면 그 그룹에 들어가고, 밖에 놓으면 나온다. 어디에 들어갈지 미리 보여 준다.
    const c = middle(boxOf(g.nodes[0]!))
    g.into = g.whole ? undefined : g.boxes.findLast((b) => within({ x: c.x + g.by!.x, y: c.y + g.by!.y }, b.bounds))?.id
  }

  /** 맞은편 변(Alt를 누르면 가운데)을 고정하고 크기를 바꾼다. 기울어진 도형은 기울어진 방향 그대로 늘린다. */
  private resized(g: Gesture & { kind: 'resize' }, p: Point): Frame {
    const { frame: f, grip } = g
    const { shift, alt } = this.mods
    const c = middle(f)
    const at = f.angle ? p : this.snap({ x: p.x - g.hold.x, y: p.y - g.hold.y }, g.nodes, grip)
    const q = f.angle ? spin(at, c, -f.angle) : at
    const target = f.angle ? { x: q.x - g.hold.x, y: q.y - g.hold.y } : q
    const [sx, sy] = [grip.includes('e') ? 1 : grip.includes('w') ? -1 : 0, grip.includes('s') ? 1 : grip.includes('n') ? -1 : 0]
    const both = alt ? 2 : 1
    const fixed = { x: alt ? c.x : c.x - (sx * f.w) / 2, y: alt ? c.y : c.y - (sy * f.h) / 2 }
    let w = sx ? Math.max(MIN, (target.x - fixed.x) * sx * both) : f.w
    let h = sy ? Math.max(MIN, (target.y - fixed.y) * sy * both) : f.h
    // 기울어진 도형이 섞여 있으면 비율을 지켜야 모양이 찌그러지지 않는다.
    if (shift || (g.nodes.length > 1 && g.nodes.some((n) => (n.angle ?? 0) % 90))) {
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
    const ids = new Set(skip.map((n) => n.id))
    return Object.values(this.sync.doc.nodes).flatMap((n) => {
      if (ids.has(n.id)) return []
      const b = boxOf(n)
      return axis === 'x' ? [b.x + b.w / 2, b.x, b.x + b.w] : [b.y + b.h / 2, b.y, b.y + b.h]
    })
  }
  private get reach() {
    return this.mods.cmd ? 0 : 7 / this.view.camera.zoom
  }
  private align(nodes: Node[], by: Point, lock?: 'x' | 'y'): Point {
    const b = around(nodes.map(boxOf))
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
    if (g?.kind !== 'move' || !g.by) return []
    const { by } = g
    if (g.copy) return cloneOf(g, by, g.ids, this.sync.doc)
    return g.nodes.flatMap((n): Command[] => [
      { type: 'move_node', id: n.id, x: Math.round(n.x + by.x), y: Math.round(n.y + by.y) },
      // 끄는 동안에는 소속을 바꾸지 않는다. 테두리가 마우스를 따라 출렁이지 않게 하기 위해서다.
      ...(final && g.boxes.length && !g.whole && n.group !== g.into ? [{ type: 'update_node', id: n.id, group: g.into ?? null } as Command] : []),
    ])
  }
  private preview() {
    const commands = this.commandsFor(this.gesture, false)
    if (commands.length) this.show(...commands)
    else this.view.show(this.sync.doc, !this.gesture)
    this.view.repaint('overlay')
  }
  /** 저장하지 않고 화면에만 보여 준다. 색을 고르거나 불투명도를 끄는 동안 쓴다. */
  show(...commands: Command[]) {
    this.view.show(execute(this.sync.doc, commands, this.sync.self))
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
      else this.onDraw(center, g.shape, { keepEmpty: true })
    } else if (g.kind === 'move' && g.copy && g.by) this.select(...g.nodes.map((n) => g.ids.get(n.id)!))
    else if (g.kind === 'marquee' && g.under && g.at === g.start) this.select(...g.base, g.under)
    else if (g.kind === 'connect') {
      if (this.tool === 'arrow' && !this.locked) this.setTool('select')
      const from = this.sync.doc.nodes[g.from]!
      if (g.over) {
        const id = crypto.randomUUID()
        const { fill: _f, corners: _c, ...look } = this.look
        this.run({ type: 'connect', id, from: g.from, to: g.over }, ...(Object.keys(look).length ? [{ type: 'style', id, ...look } as Command] : []))
      }
      // 빈 곳에 놓으면 그 자리에 새 박스를 만들어 잇는다.
      else if (!within(g.at, boxOf(from), 40)) this.onDraw(g.at, from.shape ?? 'rect', { from: g.from })
    }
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
    if (this.gesture?.kind === 'move' && this.gesture.keys) this.up()
  }

  /** 고른 도형 옆에 같은 모양을 만들어 잇는다. Cmd(Ctrl)를 누른 채 거듭 누르면 가지가 늘어난다. */
  private grow([dx, dy]: [number, number]) {
    const { doc } = this.sync
    const from = doc.nodes[this.flow ?? this.selected ?? '']
    if (!from) return
    this.flow = from.id
    const b = boxOf(from)
    const size = sizeOf(from)
    const [stepX, stepY] = [size.w + (dx ? 96 : 32), size.h + (dy ? 64 : 32)]
    const others = Object.values(doc.nodes).filter((n) => n.fill !== 'none' || !insideNode(n, [b.x + b.w / 2, b.y + b.h / 2]) || n.id === from.id).map(boxOf)
    let spot = from as Point
    for (let i = 0; ; i++) {
      const aside = i % 2 ? (i + 1) / 2 : -i / 2
      spot = { x: Math.round(from.x + (dx ? dx * stepX : aside * stepX)), y: Math.round(from.y + (dy ? dy * stepY : aside * stepY)) }
      if (!others.some((o) => touching({ ...spot, ...size }, o, 8))) break
    }
    const id = crypto.randomUUID()
    this.run(
      { type: 'draw_node', id, label: '', shape: from.shape, ...lookOf(from), ...spot, w: size.w, h: size.h, ...(from.group && { group: from.group }) },
      { type: 'connect', id: crypto.randomUUID(), from: from.id, to: id },
    )
    this.select(id)
    this.view.reveal(boxOf(this.sync.doc.nodes[id]!))
  }
  /** 그 방향에 있는 도형으로 선택을 옮긴다. 선으로 이어진 것을 먼저 고른다. */
  private walk([dx, dy]: [number, number]) {
    const { nodes, edges } = this.sync.doc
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
    return nodes.length ? { nodes, edges: this.linksAmong(nodes) } : undefined
  }
  /** 마우스가 있는 자리에 붙인다. 바로 복제할 때는 옆에 살짝 비켜 놓는다. */
  paste(clip: Clip, beside = false) {
    const ids = new Map<string, string>()
    const c = middle(around(clip.nodes.map(boxOf)))
    const p = this.view.has(this.at) ? this.pointer : this.view.toWorld(this.view.size.w / 2, this.view.size.h / 2)
    this.run(...cloneOf(clip, beside ? { x: 24, y: 24 } : { x: p.x - c.x, y: p.y - c.y }, ids, this.sync.doc))
    this.select(...clip.nodes.flatMap((n) => ids.get(n.id) ?? []).filter((id) => this.sync.doc.nodes[id]))
  }

  run(...commands: Command[]) {
    try {
      this.sync.submit(...commands)
    } catch (error) {
      console.warn(error)
      this.view.show(this.sync.doc)
    }
  }

  // ─ 선택 표시 그리기 ─────────────────────────────

  paint = (ctx: CanvasRenderingContext2D): boolean => {
    const doc = this.view.doc!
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
    const groupBox = (id: string) => this.view.scene.shapes.find((s) => s.kind === 'group' && s.id === id)?.bounds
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
      if (doc.nodes[id]) ringNode(id, this.view.scene.theme.color.accent, 5, 2.5)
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
      if (doc.nodes[this.hover]) ringNode(this.hover, SELECT, 3, 1)
      else if (box) ring(box, SELECT, 3, 1)
      else if (doc.edges[this.hover]) trace(this.hover, SELECT)
      ctx.globalAlpha = 1
    }

    const chosen = g?.kind === 'move' && g.copy ? g.nodes.map((n) => g.ids.get(n.id)!) : g?.kind === 'draw' ? [g.id] : [...this.selection]
    const nodes = chosen.filter((id) => doc.nodes[id])
    for (const id of chosen) {
      const box = doc.nodes[id] ? undefined : groupBox(id)
      if (nodes.length > 1 && doc.nodes[id]) ringNode(id, SELECT, 2, 1)
      else if (box) ring(box, SELECT, 4, 1.5)
      else if (doc.edges[id]) {
        ctx.globalAlpha = 0.35
        trace(id, SELECT)
        ctx.globalAlpha = 1
      }
    }
    const frame = this.frameOf(doc, nodes)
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
    if (dotted && doc.nodes[dotted]) for (const h of this.handlesOf(dotted)) dot(h, this.handle?.x === h.x && this.handle.y === h.y ? 6 : 3.5, this.handle?.x === h.x && this.handle.y === h.y)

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
    if (g?.kind === 'connect') {
      const from = doc.nodes[g.from]!
      ctx.strokeStyle = SELECT
      ctx.lineWidth = 1.5 * px
      ctx.beginPath()
      const start = this.handlesOf(g.from).reduce((a, b) => (Math.hypot(a.x - g.at.x, a.y - g.at.y) <= Math.hypot(b.x - g.at.x, b.y - g.at.y) ? a : b))
      ctx.moveTo(start.x, start.y)
      ctx.lineTo(g.at.x, g.at.y)
      ctx.stroke()
      if (g.over) ringNode(g.over, SELECT, 4, 1.5)
      else if (!within(g.at, boxOf(from), 40)) {
        const { w, h } = PRESET[from.shape ?? 'rect']
        ctx.setLineDash([4 * px, 4 * px])
        ring({ x: g.at.x - w / 2, y: g.at.y - h / 2, w, h }, SELECT, 0, 1)
        ctx.setLineDash([])
      }
    }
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
export const presetOf = (shape: ShapeName, center: Point): Box => {
  const { w, h } = PRESET[shape]
  return { x: Math.round(center.x - w / 2), y: Math.round(center.y - h / 2), w, h }
}
