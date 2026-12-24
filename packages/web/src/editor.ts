import { NODE_H, NODE_W, execute, type Change, type Command, type Doc, type Node } from '@any-draw/core'
import { pathOf } from './renderer.ts'
import type { SyncClient } from './sync.ts'
import type { View } from './view.ts'

export type Tool = 'select' | 'box' | 'arrow'
type Point = { x: number; y: number }

type Gesture =
  | { kind: 'pan'; last: Point }
  | { kind: 'move'; node: Node; start: Point; doc?: Doc; to?: Point; guides: { x?: number; y?: number } }
  | { kind: 'connect'; from: string; at: Point; over?: string }

const SELECT = '#2f5fe0'
const FLASH_MS = 1600
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const scratch = document.createElement('canvas').getContext('2d')!

/** 마우스 조작을 명령으로 바꾼다. 문서를 직접 고치지 않고 항상 sync.submit을 거친다. */
export class Editor {
  tool: Tool = 'select'
  selected?: string
  onChange = () => {}
  onEdit = (_id: string) => {}
  onDraw = (_at: Point) => {}
  private gesture?: Gesture
  private flashes = new Map<string, number>()
  private cursors = new Map<string, { name: string } & Point>()
  private view: View
  private sync: SyncClient

  constructor(canvas: HTMLCanvasElement, view: View, sync: SyncClient) {
    this.view = view
    this.sync = sync
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId)
      this.down(e)
    })
    canvas.addEventListener('pointermove', (e) => this.move(e))
    canvas.addEventListener('pointerup', () => this.up())
    canvas.addEventListener('pointercancel', () => this.cancel())
    canvas.addEventListener('dblclick', (e) => {
      const hit = this.hit(this.view.toWorld(e.offsetX, e.offsetY))
      if (hit) this.onEdit(hit)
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
  }

  setTool(tool: Tool) {
    this.tool = tool
    this.onChange()
  }
  select(id?: string) {
    this.selected = id
    this.onChange()
    this.view.repaint('overlay')
  }
  cancel() {
    this.gesture = undefined
    this.setTool('select')
    this.view.show(this.sync.doc)
    this.view.repaint('overlay')
  }

  /** 서버에서 새 문서가 왔을 때 부른다. 끌고 있는 중이면 끌던 상태를 새 문서 위에 다시 얹는다. */
  refresh(change?: Change) {
    const { doc } = this.sync
    if (this.selected && !doc.nodes[this.selected] && !doc.edges[this.selected]) this.selected = undefined
    const g = this.gesture
    if (g?.kind === 'move' && !doc.nodes[g.node.id]) this.gesture = undefined
    if (g?.kind === 'connect' && !doc.nodes[g.from]) this.gesture = undefined
    this.view.show(this.gesture?.kind === 'move' ? this.preview(this.gesture) : doc)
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
      (s) => s.kind === 'edge' && s.prims.some((q) => q.kind === 'path' && (q.stroke ? scratch.isPointInStroke(pathOf(q), p.x, p.y) : scratch.isPointInPath(pathOf(q), p.x, p.y))),
    )?.id
  }

  private down(e: PointerEvent) {
    const p = this.view.toWorld(e.offsetX, e.offsetY)
    if (e.button === 1) return void (this.gesture = { kind: 'pan', last: { x: e.offsetX, y: e.offsetY } })
    if (e.button !== 0) return
    const node = this.hitNode(p)
    if (this.tool === 'box') {
      this.setTool('select')
      this.onDraw({ x: p.x - NODE_W / 2, y: p.y - NODE_H / 2 })
    } else if (this.tool === 'arrow' && node) this.gesture = { kind: 'connect', from: node.id, at: p }
    else {
      const hit = this.hit(p)
      this.select(hit)
      if (node && this.tool === 'select') this.gesture = { kind: 'move', node, start: p, guides: {} }
      else if (!hit) this.gesture = { kind: 'pan', last: { x: e.offsetX, y: e.offsetY } }
    }
  }

  private lastCursor = 0
  private move(e: PointerEvent) {
    const p = this.view.toWorld(e.offsetX, e.offsetY)
    if (e.timeStamp - this.lastCursor > 50) {
      this.lastCursor = e.timeStamp
      this.sync.cursor(p.x, p.y)
    }
    const g = this.gesture
    if (!g) return
    if (g.kind === 'pan') {
      this.view.pan(g.last.x - e.offsetX, g.last.y - e.offsetY)
      g.last = { x: e.offsetX, y: e.offsetY }
    } else if (g.kind === 'connect') {
      g.at = p
      const over = this.hitNode(p)?.id
      g.over = over === g.from ? undefined : over
      this.view.repaint('overlay')
    } else {
      // 클릭하다 손이 조금 떨린 것은 이동으로 보지 않는다.
      if (!g.to && Math.hypot(p.x - g.start.x, p.y - g.start.y) * this.view.camera.zoom < 4) return
      this.snap(g, { x: g.node.x + p.x - g.start.x, y: g.node.y + p.y - g.start.y }, e.altKey)
      this.view.show(this.preview(g))
      this.view.repaint('overlay')
    }
  }

  /** 다른 노드와 줄이 거의 맞으면 정확히 맞춘다. Alt를 누르면 끈다. */
  private snap(g: Gesture & { kind: 'move' }, want: Point, off: boolean) {
    const reach = off ? 0 : 7 / this.view.camera.zoom
    const others = Object.values(this.sync.doc.nodes).filter((n) => n.id !== g.node.id)
    const nearest = (axis: 'x' | 'y') => {
      let best: number | undefined
      for (const n of others) if (Math.abs(n[axis] - want[axis]) < Math.min(reach, Math.abs((best ?? Infinity) - want[axis]))) best = n[axis]
      return best
    }
    g.guides = { x: nearest('x'), y: nearest('y') }
    g.to = { x: Math.round(g.guides.x ?? want.x), y: Math.round(g.guides.y ?? want.y) }
  }

  private preview(g: Gesture & { kind: 'move' }) {
    return g.to ? execute(this.sync.doc, [{ type: 'move_node', id: g.node.id, ...g.to }], this.sync.self) : this.sync.doc
  }

  private up() {
    const g = this.gesture
    this.gesture = undefined
    if (g?.kind === 'move' && g.to) this.run({ type: 'move_node', id: g.node.id, ...g.to })
    if (g?.kind === 'connect') {
      this.setTool('select')
      if (g.over) this.run({ type: 'connect', id: crypto.randomUUID(), from: g.from, to: g.over })
    }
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
    const ring = (n: Point, color: string, gap: number, width: number) => {
      ctx.strokeStyle = color
      ctx.lineWidth = width * px
      ctx.beginPath()
      ctx.roundRect(n.x - gap, n.y - gap, NODE_W + gap * 2, NODE_H + gap * 2, 10)
      ctx.stroke()
    }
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
      const node = doc.nodes[id]
      if (node) ring(node, this.view.scene.theme.color.accent, 5, 2.5)
      else if (doc.edges[id]) trace(id, this.view.scene.theme.color.accent)
    }
    ctx.globalAlpha = 1

    if (this.selected) {
      const node = doc.nodes[this.selected]
      if (node) ring(g?.kind === 'move' && g.to ? g.to : node, SELECT, 4, 1.5)
      else {
        ctx.globalAlpha = 0.35
        trace(this.selected, SELECT)
        ctx.globalAlpha = 1
      }
    }
    if (g?.kind === 'move' && g.to) {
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
    if (g?.kind === 'connect') {
      const from = doc.nodes[g.from]!
      ctx.strokeStyle = SELECT
      ctx.lineWidth = 1.5 * px
      ctx.beginPath()
      ctx.moveTo(from.x + NODE_W / 2, from.y + NODE_H / 2)
      ctx.lineTo(g.at.x, g.at.y)
      ctx.stroke()
      if (g.over) ring(doc.nodes[g.over]!, SELECT, 4, 1.5)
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
