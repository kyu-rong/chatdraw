import { buildScene, type Box, type Doc, type Scene } from '@any-draw/core'
import { drawScene, type Camera } from './renderer.ts'

/** 주소에 ?perf를 붙이면 구간별 시간을 performance.measure로 남긴다. */
const profiling = new URLSearchParams(location.search).has('perf')
const timed = <T>(name: string, run: () => T): T => {
  if (!profiling) return run()
  const start = performance.now()
  const result = run()
  performance.measure(`any-draw:${name}`, { start })
  return result
}

/**
 * 캔버스 두 장을 쓴다. base는 그림, overlay는 선택 표시와 커서처럼 자주 바뀌는 것.
 * 커서가 움직일 때 그림 전체를 다시 그리지 않기 위해서다.
 */
export class View {
  camera: Camera = { x: 0, y: 0, zoom: 1 }
  scene!: Scene
  size = { w: 0, h: 0 }
  private doc?: Doc
  private dirty = { base: false, overlay: false }
  private frame = 0
  private base: CanvasRenderingContext2D
  private overlay: CanvasRenderingContext2D
  /** true를 돌려주면 다음 프레임에도 다시 부른다. */
  private paintOverlay: (ctx: CanvasRenderingContext2D) => boolean

  constructor(base: HTMLCanvasElement, overlay: HTMLCanvasElement, paintOverlay: (ctx: CanvasRenderingContext2D) => boolean) {
    this.base = base.getContext('2d', { alpha: false })!
    this.overlay = overlay.getContext('2d')!
    this.paintOverlay = paintOverlay
    // 첫 문서가 관찰자보다 먼저 도착해도 화면 가운데를 계산할 수 있어야 한다.
    this.resize()
    new ResizeObserver(() => this.resize()).observe(base)
    document.fonts.addEventListener('loadingdone', () => this.repaint())
  }

  private resize() {
    const canvas = this.base.canvas
    this.size = { w: canvas.clientWidth, h: canvas.clientHeight }
    for (const ctx of [this.base, this.overlay]) {
      ctx.canvas.width = this.size.w * devicePixelRatio
      ctx.canvas.height = this.size.h * devicePixelRatio
    }
    this.repaint()
  }

  show(doc: Doc) {
    if (doc === this.doc) return
    this.doc = doc
    this.scene = timed('scene', () => buildScene(doc))
    this.repaint()
  }

  /** 한 프레임에 여러 번 불러도 한 번만 그린다. */
  repaint(layer: 'base' | 'overlay' = 'base') {
    this.dirty.overlay = true
    if (layer === 'base') this.dirty.base = true
    this.frame ||= requestAnimationFrame(() => this.paint())
  }

  private paint() {
    this.frame = 0
    if (!this.scene) return
    if (this.dirty.base) timed('draw', () => drawScene(this.base, this.scene, this.camera, this.size, devicePixelRatio, () => this.repaint()))
    const ctx = this.overlay
    const k = this.camera.zoom * devicePixelRatio
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.setTransform(k, 0, 0, k, -this.camera.x * k, -this.camera.y * k)
    this.dirty = { base: false, overlay: false }
    if (this.paintOverlay(ctx)) this.repaint('overlay')
  }

  toWorld = (sx: number, sy: number) => ({ x: this.camera.x + sx / this.camera.zoom, y: this.camera.y + sy / this.camera.zoom })
  toScreen = (x: number, y: number) => ({ x: (x - this.camera.x) * this.camera.zoom, y: (y - this.camera.y) * this.camera.zoom })

  pan(dx: number, dy: number) {
    this.camera = { ...this.camera, x: this.camera.x + dx / this.camera.zoom, y: this.camera.y + dy / this.camera.zoom }
    this.repaint()
  }

  zoomAt(sx: number, sy: number, factor: number) {
    const at = this.toWorld(sx, sy)
    const zoom = Math.min(4, Math.max(0.05, this.camera.zoom * factor))
    this.camera = { zoom, x: at.x - sx / zoom, y: at.y - sy / zoom }
    this.repaint()
  }

  fit() {
    const b = this.scene.bounds
    const [padX, top, bottom] = [40, 72, 72]
    const { w, h } = this.size
    if (b.w && b.h && w && h) {
      const zoom = Math.min(1.25, Math.max(0.05, Math.min((w - padX * 2) / b.w, (h - top - bottom) / b.h)))
      this.camera = { zoom, x: b.x + b.w / 2 - w / 2 / zoom, y: b.y + b.h / 2 - (h + top - bottom) / 2 / zoom }
    } else this.camera = { zoom: 1, x: -w / 2, y: -h / 2 }
    this.repaint()
  }

  contains(b: Box) {
    const a = this.toScreen(b.x, b.y)
    const c = this.toScreen(b.x + b.w, b.y + b.h)
    return a.x >= 0 && a.y >= 56 && c.x <= this.size.w && c.y <= this.size.h - 56
  }
}
