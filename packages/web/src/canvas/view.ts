import { buildScene, type Box, type Doc, type Scene, type Shape } from '@any-draw/core'
import { drawScene, type Camera, type Pose, type Writing } from './renderer.ts'

/** 주소에 ?perf를 붙이면 구간별 시간을 performance.measure로 남긴다. */
const profiling = new URLSearchParams(location.search).has('perf')
const timed = <T>(name: string, run: () => T): T => {
  if (!profiling) return run()
  const start = performance.now()
  const result = run()
  performance.measure(`any-draw:${name}`, { start })
  return result
}

export const calm = matchMedia('(prefers-reduced-motion: reduce)')
const MOTION_MS = 280
const ease = (t: number) => 1 - (1 - t) ** 3
const keyOf = (shape: Shape) => `${shape.kind}:${shape.id}`
const looksSame = (a: Shape, b: Shape) => a.opacity === b.opacity && (a.prims === b.prims || JSON.stringify(a.prims) === JSON.stringify(b.prims))

interface Motion {
  start: number
  /** 노드는 이전 자리에서 미끄러져 오고, 선과 테두리는 이전 모습에서 서서히 바뀐다. */
  moves: Map<string, { dx: number; dy: number; enter: boolean; old?: Shape }>
  leaving: Shape[]
}

/**
 * 캔버스 두 장을 쓴다. base는 그림, overlay는 선택 표시와 커서처럼 자주 바뀌는 것.
 * 커서가 움직일 때 그림 전체를 다시 그리지 않기 위해서다.
 */
export class View {
  camera: Camera = { x: 0, y: 0, zoom: 1 }
  onCamera = () => {}
  private built?: Scene
  private stale = false
  private motion?: Motion
  private glide?: { start: number; from: Camera; to: Camera }
  size = { w: 0, h: 0 }
  writing?: Writing
  /** 지금 보여 주는 문서. 끄는 동안에는 아직 저장하지 않은 모습이다. */
  doc?: Doc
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

  /** 마우스가 한 프레임에 여러 번 움직여도, 화면 구성은 실제로 필요할 때 한 번만 계산한다. */
  get scene(): Scene {
    if (this.stale) {
      this.stale = false
      this.built = timed('scene', () => buildScene(this.doc!))
    }
    return this.built!
  }
  get hasScene() {
    return Boolean(this.doc)
  }

  private resize() {
    const canvas = this.base.canvas
    const whole = this.hasScene && this.size.w > 0 && this.contains(this.scene.bounds)
    this.size = { w: canvas.clientWidth, h: canvas.clientHeight }
    for (const ctx of [this.base, this.overlay]) {
      ctx.canvas.width = this.size.w * devicePixelRatio
      ctx.canvas.height = this.size.h * devicePixelRatio
    }
    // 화면에 맞춰 둔 그림은 패널을 열고 닫을 때도 맞춘다. 사용자가 확대하거나 옮긴 화면은 그림이 가려질 때만 건드린다.
    if (this.fitted === this.target || (whole && !this.contains(this.scene.bounds))) this.fit()
    this.repaint()
  }

  show(doc: Doc, animate = false) {
    if (doc === this.doc) return
    const before = animate && this.hasScene && !calm.matches ? this.scene : undefined
    this.doc = doc
    this.stale = true
    // ponytail: 도형이 많으면 전환 없이 바로 바꾼다. 큰 그림에서도 필요해지면 화면 안의 도형만 움직인다.
    if (before && before.shapes.length < 400) this.motion = this.plan(before, this.scene)
    this.repaint()
  }

  private plan(before: Scene, after: Scene): Motion | undefined {
    const old = new Map(before.shapes.map((s) => [keyOf(s), s]))
    const moves: Motion['moves'] = new Map()
    for (const shape of after.shapes) {
      const key = keyOf(shape)
      const from = old.get(key)
      old.delete(key)
      if (!from) moves.set(key, { dx: 0, dy: 0, enter: true })
      else if (shape.kind === 'node') {
        // 움직이는 도중에 또 바뀌면 지금 보이는 자리에서 이어서 움직인다.
        const now = this.poseOf(from)
        const [dx, dy] = [from.x + (now?.dx ?? 0) - shape.x, from.y + (now?.dy ?? 0) - shape.y]
        const same = looksSame(from, shape)
        if (dx || dy || !same) moves.set(key, { dx, dy, enter: false, ...(!same && { old: from }) })
      } else if (from.x !== shape.x || from.y !== shape.y || !looksSame(from, shape)) {
        moves.set(key, { dx: 0, dy: 0, enter: true })
        old.set(key, from)
      }
    }
    return moves.size || old.size ? { start: performance.now(), moves, leaving: [...old.values()] } : undefined
  }

  private progress = () => (this.motion ? ease(Math.min(1, (performance.now() - this.motion.start) / MOTION_MS)) : 1)

  poseOf = (shape: { id: string; kind: Shape['kind'] }): Pose | undefined => {
    const move = this.motion?.moves.get(`${shape.kind}:${shape.id}`)
    if (!move) return
    const t = this.progress()
    return {
      dx: move.dx * (1 - t),
      dy: move.dy * (1 - t),
      alpha: move.enter || move.old ? t : 1,
      scale: move.enter && shape.kind === 'node' ? 0.9 + 0.1 * t : 1,
      ...(move.old && { old: { shape: move.old, alpha: 1 } }),
    }
  }

  /** 한 프레임에 여러 번 불러도 한 번만 그린다. */
  repaint(layer: 'base' | 'overlay' = 'base') {
    this.dirty.overlay = true
    if (layer === 'base') this.dirty.base = true
    this.frame ||= requestAnimationFrame(() => this.paint())
  }

  private paint() {
    this.frame = 0
    if (!this.hasScene) return
    if (this.glide) {
      const { start, from, to } = this.glide
      const t = ease(Math.min(1, (performance.now() - start) / MOTION_MS))
      const zoom = from.zoom * (to.zoom / from.zoom) ** t
      // 화면 가운데가 곧게 움직이도록 가운데 점을 기준으로 잇는다.
      const mid = (axis: 'x' | 'y', size: number) => (from[axis] + size / 2 / from.zoom) * (1 - t) + (to[axis] + size / 2 / to.zoom) * t - size / 2 / zoom
      this.camera = t === 1 ? to : { zoom, x: mid('x', this.size.w), y: mid('y', this.size.h) }
      if (t === 1) this.glide = undefined
      this.onCamera()
    }
    if (this.dirty.base) {
      const fade = 1 - this.progress()
      const leaving = (this.motion?.leaving ?? []).map((shape) => ({ shape, alpha: fade }))
      timed('draw', () => drawScene(this.base, this.scene, this.camera, this.size, devicePixelRatio, () => this.repaint(), this.motion && this.poseOf, leaving, this.writing))
    }
    const ctx = this.overlay
    const k = this.camera.zoom * devicePixelRatio
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.setTransform(k, 0, 0, k, -this.camera.x * k, -this.camera.y * k)
    this.dirty = { base: false, overlay: false }
    const moving = this.motion && performance.now() - this.motion.start < MOTION_MS
    if (this.motion && !moving) this.motion = undefined
    if (this.paintOverlay(ctx)) this.repaint('overlay')
    if (moving || this.glide) this.repaint()
  }

  toWorld = (sx: number, sy: number) => ({ x: this.camera.x + sx / this.camera.zoom, y: this.camera.y + sy / this.camera.zoom })
  toScreen = (x: number, y: number) => ({ x: (x - this.camera.x) * this.camera.zoom, y: (y - this.camera.y) * this.camera.zoom })

  /** 그림 전체를 화면에 맞춘 카메라. 그 뒤에 움직였으면 지금 카메라와 다르다. */
  private fitted?: Camera
  private get target() {
    return this.glide?.to ?? this.camera
  }

  /** 손으로 움직이는 즉시 자동 이동을 멈춘다. */
  private look(camera: Camera) {
    this.glide = undefined
    this.camera = camera
    this.onCamera()
    this.repaint()
  }
  private glideTo(to: Camera) {
    if (calm.matches || !this.shown) this.look(to)
    else {
      this.glide = { start: performance.now(), from: this.camera, to }
      this.repaint()
    }
    this.shown = true
  }
  private shown = false

  /** 사람이 화면을 직접 움직였다. AI가 그리는 동안 화면을 다시 가져가지 않는다. */
  steered = false

  pan(dx: number, dy: number) {
    this.steered = true
    this.look({ ...this.camera, x: this.camera.x + dx / this.camera.zoom, y: this.camera.y + dy / this.camera.zoom })
  }

  zoomAt(sx: number, sy: number, factor: number) {
    this.steered = true
    this.look(this.zoomed(sx, sy, this.camera.zoom * factor))
  }
  private zoomed(sx: number, sy: number, want: number): Camera {
    const at = this.toWorld(sx, sy)
    const zoom = Math.min(4, Math.max(0.05, want))
    return { zoom, x: at.x - sx / zoom, y: at.y - sy / zoom }
  }
  /** 버튼과 단축키로 확대할 때는 화면 가운데를 기준으로 부드럽게 바꾼다. */
  zoomTo = (zoom: number) => this.glideTo(this.zoomed(this.size.w / 2, this.size.h / 2, zoom))

  /** 화면의 그 점을 그대로 둔 채 확대한다. */
  closeUp = (p: { x: number; y: number }, zoom: number) => this.glideTo(this.zoomed(p.x, p.y, zoom))

  has = (p: { x: number; y: number }) => p.x > 0 && p.y > 0 && p.x < this.size.w && p.y < this.size.h
  /** 화면 밖에 있으면 보이는 곳까지만 옮긴다. 확대 비율은 그대로 둔다. */
  reveal(b: Box) {
    const { x, y, zoom } = this.camera
    const [w, h, pad] = [this.size.w / zoom, this.size.h / zoom, 88 / zoom]
    const into = (at: number, from: number, size: number, room: number) => (from < at + pad ? from - pad : from + size > at + room - pad ? from + size + pad - room : at)
    const to = { zoom, x: into(x, b.x, b.w, w), y: into(y, b.y, b.h, h) }
    if (to.x !== x || to.y !== y) this.glideTo(to)
  }

  fit(b: Box = this.scene.bounds) {
    const [padX, top, bottom] = [40, 88, 72]
    const { w, h } = this.size
    if (b.w && b.h && w && h) {
      const zoom = Math.min(1.25, Math.max(0.05, Math.min((w - padX * 2) / b.w, (h - top - bottom) / b.h)))
      this.glideTo({ zoom, x: b.x + b.w / 2 - w / 2 / zoom, y: b.y + b.h / 2 - (h + top - bottom) / 2 / zoom })
    } else this.look({ zoom: 1, x: -w / 2, y: -h / 2 })
    if (b === this.scene.bounds) this.fitted = this.target
  }

  contains(b: Box) {
    const a = this.toScreen(b.x, b.y)
    const c = this.toScreen(b.x + b.w, b.y + b.h)
    return a.x >= 0 && a.y >= 80 && c.x <= this.size.w && c.y <= this.size.h - 56
  }
}
