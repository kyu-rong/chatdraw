import { buildScene, type Box, type Doc, type Scene, type Shape } from '@chatdraw/core'
import { drawScene, type Camera, type Pose, type Writing } from './renderer.ts'

/** With ?perf in the address, records the time of each stage with performance.measure. */
const profiling = new URLSearchParams(location.search).has('perf')
const timed = <T>(name: string, run: () => T): T => {
  if (!profiling) return run()
  const start = performance.now()
  const result = run()
  performance.measure(`chatdraw:${name}`, { start })
  return result
}

export const calm = matchMedia('(prefers-reduced-motion: reduce)')
const MOTION_MS = 280
const ease = (t: number) => 1 - (1 - t) ** 3
const keyOf = (shape: Shape) => `${shape.kind}:${shape.id}`
const looksSame = (a: Shape, b: Shape) => a.opacity === b.opacity && (a.prims === b.prims || JSON.stringify(a.prims) === JSON.stringify(b.prims))

interface Motion {
  start: number
  /** Nodes slide in from their old position, and arrows and borders fade from their old look. */
  moves: Map<string, { dx: number; dy: number; enter: boolean; old?: Shape; wait?: number }>
  until: number
  leaving: Shape[]
}

/**
 * Uses two canvases: base for the diagram, and overlay for what changes often, such as the selection and cursors.
 * That way a moving cursor does not redraw the whole diagram.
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
  /** The document being shown. During a drag, it includes changes that are not saved yet. */
  doc?: Doc
  private dirty = { base: false, overlay: false }
  private frame = 0
  private base: CanvasRenderingContext2D
  private overlay: CanvasRenderingContext2D
  /** Returning true calls it again on the next frame. */
  private paintOverlay: (ctx: CanvasRenderingContext2D) => boolean

  constructor(base: HTMLCanvasElement, overlay: HTMLCanvasElement, paintOverlay: (ctx: CanvasRenderingContext2D) => boolean) {
    this.base = base.getContext('2d', { alpha: false })!
    this.overlay = overlay.getContext('2d')!
    this.paintOverlay = paintOverlay
    // The middle of the screen must be known even if the first document arrives before the observer runs.
    this.resize()
    new ResizeObserver(() => this.resize()).observe(base)
    document.fonts.addEventListener('loadingdone', () => this.repaint())
  }

  /** However often the mouse moves in a frame, the scene is built only once, when it is needed. */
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
    // A diagram fitted to the screen is fitted again when a panel opens or closes. A view the user zoomed or moved changes only if the diagram would be covered.
    if (this.fitted === this.target || (whole && !this.contains(this.scene.bounds))) this.fit()
    this.repaint()
  }

  show(doc: Doc, animate = false, oneByOne = false) {
    if (doc === this.doc) return
    const before = animate && this.hasScene && !calm.matches ? this.scene : undefined
    this.doc = doc
    this.stale = true
    // ponytail: with many shapes, changes appear without a transition. If large diagrams need it, animate only the shapes in view.
    if (before && before.shapes.length < 400) this.motion = this.plan(before, this.scene, oneByOne)
    this.repaint()
  }

  private plan(before: Scene, after: Scene, oneByOne: boolean): Motion | undefined {
    const old = new Map(before.shapes.map((s) => [keyOf(s), s]))
    const moves: Motion['moves'] = new Map()
    for (const shape of after.shapes) {
      const key = keyOf(shape)
      const from = old.get(key)
      old.delete(key)
      const late = this.motion?.moves.get(key)
      if (!from) moves.set(key, { dx: 0, dy: 0, enter: true })
      else if (late?.enter && late.wait) moves.set(key, { dx: 0, dy: 0, enter: true, wait: late.wait + this.motion!.start - performance.now() })
      else if (shape.kind === 'node') {
        // If it changes again midway, continue from the position on screen.
        const now = this.poseOf(from)
        const [dx, dy] = [from.x + (now?.dx ?? 0) - shape.x, from.y + (now?.dy ?? 0) - shape.y]
        const same = looksSame(from, shape)
        if (dx || dy || !same) moves.set(key, { dx, dy, enter: false, ...(!same && { old: from }) })
      } else if (from.x !== shape.x || from.y !== shape.y || !looksSame(from, shape)) {
        moves.set(key, { dx: 0, dy: 0, enter: true })
        old.set(key, from)
      }
    }
    if (oneByOne) this.stagger(moves)
    const until = Math.max(0, ...[...moves.values()].map((m) => m.wait ?? 0)) + MOTION_MS
    return moves.size || old.size ? { start: performance.now(), until, moves, leaving: [...old.values()] } : undefined
  }

  /** New boxes appear one after another in their final places, each arrow after both of its ends, and what matters most is colored last. */
  private stagger(moves: Motion['moves']) {
    const doc = this.doc!
    const isNew = (key: string) => moves.get(key)?.enter && !moves.get(key)!.old && !moves.get(key)!.wait
    const nodes = Object.keys(doc.nodes).filter((id) => isNew(`node:${id}`))
    const first = [...moves.values()].some((m) => m.dx || m.dy) ? MOTION_MS : 0
    const gap = Math.min(140, 3000 / nodes.length)
    nodes.forEach((id, i) => (moves.get(`node:${id}`)!.wait = first + (i + 1) * gap))
    const at = (id: string) => moves.get(`node:${id}`)?.wait ?? first
    let last = first
    for (const { id, from, to } of Object.values(doc.edges)) {
      const key = `edge:${id}`
      if (isNew(key)) last = Math.max(last, (moves.get(key)!.wait = Math.max(at(from), at(to)) + 60))
    }
    const plain = buildScene({ ...doc, nodes: Object.fromEntries(Object.entries(doc.nodes).map(([id, n]) => [id, { ...n, emphasis: false }])) })
    this.colored = {
      at: Math.max(last, ...nodes.map(at)) + MOTION_MS,
      plain: new Map(plain.shapes.filter((s) => s.kind === 'node' && nodes.includes(s.id) && doc.nodes[s.id]?.emphasis).map((s) => [s.id, s])),
    }
    if (this.colored.plain.size) for (const id of this.colored.plain.keys()) moves.set(`color:${id}`, { dx: 0, dy: 0, enter: true, wait: this.colored.at })
  }
  private colored?: { at: number; plain: Map<string, Shape> }

  private progress = (wait = 0) => (this.motion ? ease(Math.max(0, Math.min(1, (performance.now() - this.motion.start - wait) / MOTION_MS))) : 1)

  poseOf = (shape: { id: string; kind: Shape['kind'] }): Pose | undefined => {
    const move = this.motion?.moves.get(`${shape.kind}:${shape.id}`)
    if (!move) return
    const t = this.progress(move.wait)
    const plain = shape.kind === 'node' && this.colored?.plain.get(shape.id)
    if (plain) {
      const c = this.progress(this.colored!.at)
      return { dx: 0, dy: 0, alpha: c, scale: 1 + 0.06 * Math.sin(Math.PI * c), old: { shape: plain, alpha: t } }
    }
    return {
      dx: move.dx * (1 - t),
      dy: move.dy * (1 - t),
      alpha: move.enter || move.old ? t : 1,
      scale: move.enter && shape.kind === 'node' ? 0.9 + 0.1 * t : 1,
      ...(move.old && { old: { shape: move.old, alpha: 1 } }),
    }
  }

  /** However often it is called in a frame, it draws only once. */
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
      // Interpolates from the center, so that the middle of the screen moves in a straight line.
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
    const moving = this.motion && performance.now() - this.motion.start < this.motion.until
    if (this.motion && !moving) {
      this.motion = this.colored = undefined
      // The last frame still has the old look under the new one.
      this.repaint()
    }
    if (this.paintOverlay(ctx)) this.repaint('overlay')
    if (moving || this.glide) this.repaint()
  }

  toWorld = (sx: number, sy: number) => ({ x: this.camera.x + sx / this.camera.zoom, y: this.camera.y + sy / this.camera.zoom })
  toScreen = (x: number, y: number) => ({ x: (x - this.camera.x) * this.camera.zoom, y: (y - this.camera.y) * this.camera.zoom })

  /** The camera that fits the whole diagram. If the view has moved since, it differs from the current camera. */
  private fitted?: Camera
  private get target() {
    return this.glide?.to ?? this.camera
  }

  /** Moving by hand stops automatic movement at once. */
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

  /** The person moved the view, so do not take it back while the AI draws. */
  steered = false

  pan(dx: number, dy: number) {
    this.steered = true
    this.look({ ...this.camera, x: this.camera.x + dx / this.camera.zoom, y: this.camera.y + dy / this.camera.zoom })
  }

  zoomAt(sx: number, sy: number, factor: number) {
    this.steered = true
    this.look(this.zoomed(sx, sy, this.camera.zoom * factor))
  }
  private zoomed(sx: number, sy: number, want: number, from = this.camera): Camera {
    const at = { x: from.x + sx / from.zoom, y: from.y + sy / from.zoom }
    const zoom = Math.min(4, Math.max(0.05, want))
    return { zoom, x: at.x - sx / zoom, y: at.y - sy / zoom }
  }
  /** Zooming with buttons or shortcuts changes smoothly around the middle of the screen. */
  zoomTo = (zoom: number) => this.glideTo(this.zoomed(this.size.w / 2, this.size.h / 2, zoom, this.target))
  /** Counts from where the view is going, so pressing twice quickly zooms twice. */
  zoomBy = (factor: number) => this.zoomTo(this.target.zoom * factor)

  /** Zooms while keeping that point of the screen in place. */
  closeUp = (p: { x: number; y: number }, zoom: number) => this.glideTo(this.zoomed(p.x, p.y, zoom))

  has = (p: { x: number; y: number }) => p.x > 0 && p.y > 0 && p.x < this.size.w && p.y < this.size.h
  /** If it is off screen, moves just far enough to show it. The zoom stays the same. */
  reveal(b: Box) {
    const { x, y, zoom } = this.camera
    const [w, h, pad] = [this.size.w / zoom, this.size.h / zoom, 88 / zoom]
    const into = (at: number, from: number, size: number, room: number) => (from < at + pad ? from - pad : from + size > at + room - pad ? from + size + pad - room : at)
    const to = { zoom, x: into(x, b.x, b.w, w), y: into(y, b.y, b.h, h) }
    if (to.x !== x || to.y !== y) this.glideTo(to)
  }

  /** What lies over the lower right corner. The diagram is fitted beside or above it. */
  corner?: HTMLElement

  fit(b: Box = this.scene.bounds, closest = 1.25) {
    const [padX, top, bottom] = [40, 88, 72]
    const { w, h } = this.size
    if (b.w && b.h && w && h) {
      const within = (w: number, h: number) => {
        const zoom = Math.min(closest, Math.max(0.05, Math.min((w - padX * 2) / b.w, (h - top - bottom) / b.h)))
        return { zoom, x: b.x + b.w / 2 - w / 2 / zoom, y: b.y + b.h / 2 - (h + top - bottom) / 2 / zoom }
      }
      let to = within(w, h)
      const over = this.corner?.getBoundingClientRect()
      if (over && (b.x + b.w - to.x) * to.zoom > over.left && (b.y + b.h - to.y) * to.zoom > over.top) {
        const [beside, above] = [within(over.left + padX / 2, h), within(w, over.top + bottom - 16)]
        to = beside.zoom > above.zoom ? beside : above
      }
      this.glideTo(to)
    } else this.look({ zoom: 1, x: -w / 2, y: -h / 2 })
    if (b === this.scene.bounds) this.fitted = this.target
  }

  /** Whether it is on screen, or will be when the view stops moving */
  contains(b: Box) {
    const { x, y, zoom } = this.target
    return b.x >= x && b.y >= y + 80 / zoom && b.x + b.w <= x + this.size.w / zoom && b.y + b.h <= y + (this.size.h - 56) / zoom
  }
}
