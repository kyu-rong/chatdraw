import { GROUP, NODE_H, NODE_W, execute, type Box, type Change, type Command, type Doc, type Node } from '@any-draw/core'
import { pathOf } from './renderer.ts'
import type { SyncClient } from './sync.ts'
import { calm, type View } from './view.ts'

export type Tool = 'select' | 'hand' | 'box' | 'arrow'
type Point = { x: number; y: number }

type Move = { kind: 'move'; nodes: Node[]; start: Point; by?: Point; guides: { x?: number; y?: number }; boxes: { id: string; bounds: Box }[]; into?: string; whole: boolean }
type Gesture =
  | { kind: 'pan'; last: Point }
  | { kind: 'marquee'; start: Point; at: Point; base: string[] }
  | { kind: 'connect'; from: string; at: Point; over?: string }
  | Move

const SELECT = '#2f5fe0'
const FLASH_MS = 1600
const scratch = document.createElement('canvas').getContext('2d')!
const inside = (p: Point, b: Box, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad
const boxOf = (n: Point): Box => ({ x: n.x, y: n.y, w: NODE_W, h: NODE_H })

/** 마우스와 키보드 조작을 명령으로 바꾼다. 문서를 직접 고치지 않고 항상 sync.submit을 거친다. */
export class Editor {
  tool: Tool = 'select'
  selection = new Set<string>()
  onChange = () => {}
  onEdit = (_id: string) => {}
  /** 빈 곳에 새 박스를 그린다. from이 있으면 그 박스에서 연결한다. */
  onDraw = (_at: Point, _from?: string) => {}
  private gesture?: Gesture
  private hover?: string
  private handle?: Point
  private space = false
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
      this.down(e)
      this.showCursor()
    })
    canvas.addEventListener('pointermove', (e) => this.move(e))
    canvas.addEventListener('pointerup', () => this.up())
    canvas.addEventListener('pointercancel', () => this.cancel())
    canvas.addEventListener('pointerleave', () => this.point(undefined))
    canvas.addEventListener('dblclick', (e) => {
      if (this.tool !== 'select') return
      const p = this.view.toWorld(e.offsetX, e.offsetY)
      const hit = this.hit(p)
      if (hit) this.onEdit(hit)
      else this.onDraw({ x: p.x - NODE_W / 2, y: p.y - NODE_H / 2 })
    })
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        if (e.ctrlKey || e.metaKey) this.view.zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.01))
        else this.view.pan(e.deltaX, e.deltaY)
      },
      { passive: false },
    )
    canvas.addEventListener('keydown', (e) => {
      const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
      if (e.key === ' ') this.space = true
      else if (way && !e.metaKey && !e.ctrlKey) this.nudge(way[0]! * (e.shiftKey ? 1 : 8), way[1]! * (e.shiftKey ? 1 : 8))
      else return
      e.preventDefault()
      this.showCursor()
    })
    // 방향키를 누르고 있는 동안의 이동은 손을 뗄 때 한 번에 반영해, 실행 취소도 한 번이면 되게 한다.
    canvas.addEventListener('keyup', (e) => {
      if (e.key === ' ') this.space = false
      else if (e.key.startsWith('Arrow') && this.gesture?.kind === 'move') this.up()
      this.showCursor()
    })
    canvas.addEventListener('blur', () => {
      this.space = false
      if (this.gesture?.kind === 'move') this.up()
    })
  }

  /** 하나만 골랐을 때의 대상 */
  get selected() {
    return this.selection.size === 1 ? [...this.selection][0] : undefined
  }

  setTool(tool: Tool) {
    this.tool = tool
    this.point(undefined)
    this.showCursor()
    this.onChange()
  }
  select(...ids: string[]) {
    this.selection = new Set(ids)
    this.onChange()
    this.view.repaint('overlay')
  }
  selectAll = () => this.select(...Object.keys(this.sync.doc.nodes))
  cancel() {
    this.gesture = undefined
    this.setTool('select')
    this.view.show(this.sync.doc, true)
    this.view.repaint('overlay')
  }

  /** 서버에서 새 문서가 왔을 때 부른다. 끌고 있는 중이면 끌던 상태를 새 문서 위에 다시 얹는다. */
  refresh(change?: Change) {
    const { doc } = this.sync
    for (const id of this.selection) if (!doc.nodes[id] && !doc.edges[id] && !doc.groups[id]) this.selection.delete(id)
    const g = this.gesture
    if (g?.kind === 'move' && g.nodes.some((n) => !doc.nodes[n.id])) this.gesture = undefined
    if (g?.kind === 'connect' && !doc.nodes[g.from]) this.gesture = undefined
    if (this.gesture?.kind === 'move') this.view.show(this.preview(this.gesture))
    else this.view.show(doc, true)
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

  private hitNode(p: Point) {
    return Object.values(this.sync.doc.nodes).findLast((n) => p.x >= n.x && p.x <= n.x + NODE_W && p.y >= n.y && p.y <= n.y + NODE_H)
  }
  private hit(p: Point): string | undefined {
    const node = this.hitNode(p)
    if (node) return node.id
    scratch.lineWidth = 12 / this.view.camera.zoom
    return this.view.scene.shapes.findLast(
      (s) =>
        (s.kind === 'edge' && s.prims.some((q) => q.kind === 'path' && (q.stroke ? scratch.isPointInStroke(pathOf(q), p.x, p.y) : scratch.isPointInPath(pathOf(q), p.x, p.y)))) ||
        (s.kind === 'group' && inside(p, { ...s.bounds, h: GROUP.head })),
    )?.id
  }

  /** 박스 둘레의 연결점. 끌면 화살표가 된다. */
  private handlesOf(id: string): Point[] {
    const n = this.sync.doc.nodes[id]!
    const out = 13 / this.view.camera.zoom
    const [cx, cy] = [n.x + NODE_W / 2, n.y + NODE_H / 2]
    return [{ x: n.x - out, y: cy }, { x: n.x + NODE_W + out, y: cy }, { x: cx, y: n.y - out }, { x: cx, y: n.y + NODE_H + out }]
  }

  /** 마우스 아래에 있는 것을 기억해 테두리와 연결점, 커서 모양으로 알려 준다. */
  private point(p: Point | undefined) {
    const px = 1 / this.view.camera.zoom
    const { doc } = this.sync
    const was = [this.hover, this.handle?.x, this.handle?.y].join()
    // 연결점은 박스 바깥에 있으므로, 그쪽으로 옮겨 가는 동안에도 박스를 가리킨 것으로 본다.
    const near = p && this.hover && doc.nodes[this.hover] && inside(p, boxOf(doc.nodes[this.hover]!), 22 * px) ? this.hover : undefined
    const over = p && this.tool !== 'hand' && this.tool !== 'box' ? this.hit(p) : undefined
    this.hover = over && doc.nodes[over] ? over : (near ?? over)
    this.handle = p && this.tool === 'select' && this.hover && doc.nodes[this.hover] && !this.hitNode(p) ? this.handlesOf(this.hover).find((h) => Math.hypot(h.x - p.x, h.y - p.y) < 11 * px) : undefined
    if (was === [this.hover, this.handle?.x, this.handle?.y].join()) return
    this.showCursor()
    this.view.repaint('overlay')
  }

  private showCursor() {
    const g = this.gesture
    this.canvas.style.cursor =
      g?.kind === 'pan' ? 'grabbing'
      : this.space || this.tool === 'hand' ? 'grab'
      : this.tool !== 'select' || this.handle || g?.kind === 'connect' ? 'crosshair'
      : this.hover || g?.kind === 'move' ? 'move'
      : 'default'
  }

  /** 그룹을 고르면 안에 든 박스를 모두 옮긴다. */
  private nodesIn(ids: Iterable<string>): Node[] {
    const { nodes, groups } = this.sync.doc
    const wanted = new Set(ids)
    return Object.values(nodes).filter((n) => {
      if (wanted.has(n.id)) return true
      for (let g = n.group; g; g = groups[g]?.parent) if (wanted.has(g)) return true
      return false
    })
  }

  private startMove(start: Point): Move | undefined {
    const nodes = this.nodesIn(this.selection)
    if (!nodes.length) return
    const boxes = this.view.scene.shapes.filter((s) => s.kind === 'group').map(({ id, bounds }) => ({ id, bounds }))
    return { kind: 'move', nodes, start, guides: {}, boxes, whole: [...this.selection].some((id) => this.sync.doc.groups[id]) }
  }

  private nudge(dx: number, dy: number) {
    const g = this.gesture ?? (this.gesture = this.startMove({ x: 0, y: 0 }))
    if (g?.kind !== 'move') return
    this.moveBy(g, { x: (g.by?.x ?? 0) + dx, y: (g.by?.y ?? 0) + dy })
  }

  private down(e: PointerEvent) {
    const p = this.view.toWorld(e.offsetX, e.offsetY)
    const pan = () => void (this.gesture = { kind: 'pan', last: { x: e.offsetX, y: e.offsetY } })
    if (e.button === 1) return pan()
    if (e.button !== 0) return
    if (this.space || this.tool === 'hand') return pan()
    this.point(p)
    if (this.tool === 'box') {
      this.setTool('select')
      return this.onDraw({ x: p.x - NODE_W / 2, y: p.y - NODE_H / 2 })
    }
    if (this.handle) return void (this.gesture = { kind: 'connect', from: this.hover!, at: p })
    const hit = this.hit(p)
    if (this.tool === 'arrow') {
      if (hit && this.sync.doc.nodes[hit]) this.gesture = { kind: 'connect', from: hit, at: p }
      return
    }
    if (!hit) {
      if (!e.shiftKey) this.select()
      // 손가락으로는 화면을 끄는 것이 자연스럽다. 마우스로 빈 곳을 끌면 여러 개를 고른다.
      if (e.pointerType === 'touch') return pan()
      this.gesture = { kind: 'marquee', start: p, at: p, base: [...this.selection] }
      return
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
  private move(e: PointerEvent) {
    const p = this.view.toWorld(e.offsetX, e.offsetY)
    if (e.timeStamp - this.lastCursor > 50) {
      this.lastCursor = e.timeStamp
      this.sync.cursor(p.x, p.y)
    }
    const g = this.gesture
    if (!g) return this.point(p)
    if (g.kind === 'pan') {
      this.view.pan(g.last.x - e.offsetX, g.last.y - e.offsetY)
      g.last = { x: e.offsetX, y: e.offsetY }
    } else if (g.kind === 'marquee') {
      g.at = p
      const area = { x: Math.min(p.x, g.start.x), y: Math.min(p.y, g.start.y), w: Math.abs(p.x - g.start.x), h: Math.abs(p.y - g.start.y) }
      const caught = Object.values(this.sync.doc.nodes).filter((n) => n.x < area.x + area.w && n.x + NODE_W > area.x && n.y < area.y + area.h && n.y + NODE_H > area.y)
      this.select(...g.base, ...caught.map((n) => n.id))
    } else if (g.kind === 'connect') {
      g.at = p
      const over = this.hitNode(p)?.id
      g.over = over === g.from ? undefined : over
      this.view.repaint('overlay')
    } else {
      // 클릭하다 손이 조금 떨린 것은 이동으로 보지 않는다.
      if (!g.by && Math.hypot(p.x - g.start.x, p.y - g.start.y) * this.view.camera.zoom < 4) return
      this.moveBy(g, this.snap(g, { x: p.x - g.start.x, y: p.y - g.start.y }, e.altKey))
    }
  }

  private moveBy(g: Move, by: Point) {
    g.by = by
    // 박스를 그룹 안에 놓으면 그 그룹에 들어가고, 밖에 놓으면 나온다. 어디에 들어갈지 미리 보여 준다.
    const n = g.nodes[0]!
    const center = { x: n.x + by.x + NODE_W / 2, y: n.y + by.y + NODE_H / 2 }
    g.into = g.whole ? undefined : g.boxes.findLast((b) => inside(center, b.bounds))?.id
    this.view.show(this.preview(g))
    this.view.repaint('overlay')
  }

  /** 다른 박스와 줄이 거의 맞으면 정확히 맞춘다. Alt를 누르면 끈다. */
  private snap(g: Move, by: Point, off: boolean): Point {
    const reach = off ? 0 : 7 / this.view.camera.zoom
    const moving = new Set(g.nodes.map((n) => n.id))
    const others = Object.values(this.sync.doc.nodes).filter((n) => !moving.has(n.id))
    const lead = g.nodes[0]!
    const nearest = (axis: 'x' | 'y') => {
      const want = lead[axis] + by[axis]
      let best: number | undefined
      for (const n of others) if (Math.abs(n[axis] - want) < Math.min(reach, Math.abs((best ?? Infinity) - want))) best = n[axis]
      return best
    }
    g.guides = { x: nearest('x'), y: nearest('y') }
    return { x: Math.round((g.guides.x ?? lead.x + by.x) - lead.x), y: Math.round((g.guides.y ?? lead.y + by.y) - lead.y) }
  }

  private commandsFor(g: Move): Command[] {
    if (!g.by) return []
    const { x, y } = g.by
    return g.nodes.flatMap((n): Command[] => [
      { type: 'move_node', id: n.id, x: Math.round(n.x + x), y: Math.round(n.y + y) },
      ...(g.boxes.length && !g.whole && n.group !== g.into ? [{ type: 'update_node', id: n.id, group: g.into ?? null } as Command] : []),
    ])
  }
  private preview(g: Move): Doc {
    // 끄는 동안에는 소속을 바꾸지 않는다. 테두리가 마우스를 따라 출렁이지 않게 하기 위해서다.
    const moves = this.commandsFor(g).filter((c) => c.type === 'move_node')
    return moves.length ? execute(this.sync.doc, moves, this.sync.self) : this.sync.doc
  }

  private up() {
    const g = this.gesture
    this.gesture = undefined
    if (g?.kind === 'move' && g.by) this.run(...this.commandsFor(g))
    if (g?.kind === 'connect') {
      if (this.tool === 'arrow') this.setTool('select')
      const from = this.sync.doc.nodes[g.from]!
      if (g.over) this.run({ type: 'connect', id: crypto.randomUUID(), from: g.from, to: g.over })
      // 빈 곳에 놓으면 그 자리에 새 박스를 만들어 잇는다.
      else if (!inside(g.at, boxOf(from), 40)) this.onDraw({ x: g.at.x - NODE_W / 2, y: g.at.y - NODE_H / 2 }, g.from)
    }
    this.showCursor()
    this.view.repaint('overlay')
  }

  run(...commands: Command[]) {
    try {
      this.sync.submit(...commands)
    } catch (error) {
      console.warn(error)
      this.view.show(this.sync.doc)
    }
  }

  paint = (ctx: CanvasRenderingContext2D): boolean => {
    const { doc } = this.sync
    const px = 1 / this.view.camera.zoom
    const now = performance.now()
    const g = this.gesture
    const ring = (n: Box, color: string, gap: number, width: number) => {
      ctx.strokeStyle = color
      ctx.lineWidth = width * px
      ctx.beginPath()
      ctx.roundRect(n.x - gap, n.y - gap, n.w + gap * 2, n.h + gap * 2, 10)
      ctx.stroke()
    }
    // 전환 중에는 테두리도 박스와 함께 움직인다.
    const nodeBox = (id: string) => {
      const n = doc.nodes[id]!
      const by = g?.kind === 'move' && g.nodes.some((m) => m.id === id) ? g.by : undefined
      const pose = this.view.poseOf({ id, kind: 'node' })
      return boxOf({ x: n.x + (by?.x ?? 0) + (pose?.dx ?? 0), y: n.y + (by?.y ?? 0) + (pose?.dy ?? 0) })
    }
    const groupBox = (id: string) => this.view.scene.shapes.find((s) => s.kind === 'group' && s.id === id)?.bounds
    const trace = (id: string, color: string) => {
      const shape = this.view.scene.shapes.find((s) => s.kind === 'edge' && s.id === id)
      ctx.strokeStyle = color
      ctx.lineWidth = 4 * px
      for (const p of shape?.prims ?? []) if (p.kind === 'path' && p.stroke) ctx.stroke(pathOf(p))
    }

    for (const [id, until] of this.flashes) {
      const left = (until - now) / FLASH_MS
      if (left <= 0) {
        this.flashes.delete(id)
        continue
      }
      ctx.globalAlpha = calm.matches ? 0.6 : left
      if (doc.nodes[id]) ring(nodeBox(id), this.view.scene.theme.color.accent, 5, 2.5)
      else if (doc.edges[id]) trace(id, this.view.scene.theme.color.accent)
    }
    ctx.globalAlpha = 1

    if (this.hover && !g && !this.selection.has(this.hover)) {
      ctx.globalAlpha = 0.45
      const box = doc.nodes[this.hover] ? nodeBox(this.hover) : groupBox(this.hover)
      if (box) ring(box, SELECT, 3, 1)
      else if (doc.edges[this.hover]) trace(this.hover, SELECT)
      ctx.globalAlpha = 1
    }
    for (const id of this.selection) {
      const box = doc.nodes[id] ? nodeBox(id) : groupBox(id)
      if (box) ring(box, SELECT, 4, 1.5)
      else {
        ctx.globalAlpha = 0.35
        trace(id, SELECT)
        ctx.globalAlpha = 1
      }
    }
    const dotted = this.tool === 'select' && !g ? this.hover : undefined
    if (dotted && doc.nodes[dotted]) {
      for (const h of this.handlesOf(dotted)) {
        const active = this.handle?.x === h.x && this.handle.y === h.y
        ctx.beginPath()
        ctx.arc(h.x, h.y, (active ? 6 : 4) * px, 0, Math.PI * 2)
        ctx.fillStyle = active ? SELECT : '#fff'
        ctx.strokeStyle = SELECT
        ctx.lineWidth = 1.5 * px
        ctx.fill()
        ctx.stroke()
      }
    }
    if (g?.kind === 'move' && g.by) {
      const into = g.boxes.find((b) => b.id === g.into)
      if (into && g.nodes.some((n) => n.group !== g.into)) ring(into.bounds, SELECT, 0, 2)
      const a = this.view.toWorld(0, 0)
      const b = this.view.toWorld(this.view.size.w, this.view.size.h)
      ctx.strokeStyle = SELECT
      ctx.lineWidth = px
      ctx.setLineDash([4 * px, 4 * px])
      ctx.beginPath()
      if (g.guides.x !== undefined) (ctx.moveTo(g.guides.x + NODE_W / 2, a.y), ctx.lineTo(g.guides.x + NODE_W / 2, b.y))
      if (g.guides.y !== undefined) (ctx.moveTo(a.x, g.guides.y + NODE_H / 2), ctx.lineTo(b.x, g.guides.y + NODE_H / 2))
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
      if (g.over) ring(boxOf(doc.nodes[g.over]!), SELECT, 4, 1.5)
      else if (!inside(g.at, boxOf(from), 40)) {
        ctx.setLineDash([4 * px, 4 * px])
        ring(boxOf({ x: g.at.x - NODE_W / 2, y: g.at.y - NODE_H / 2 }), SELECT, 0, 1)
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
