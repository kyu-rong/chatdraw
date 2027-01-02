import {
  bend,
  boxOf,
  execute,
  foldingOf,
  isCard,
  isEnd,
  isInside,
  messagesWith,
  sectionOf,
  sectionOfGroup,
  spotFor,
  standIn,
  unfoldedMoves,
  visible,
  zoneAt,
  zoneBoxes,
  type Change,
  type Command,
  type Look,
  type Node,
  type Part,
} from '@chatdraw/core'
import type { View } from '../canvas/view.ts'
import { locked } from '../shared/access.ts'
import { isMac } from '../shared/dom.ts'
import type { SyncClient } from '../shared/sync.ts'
import { cloneOf, copiedBy, type Clip } from './clip.ts'
import { commandsFor, removalOf } from './commands.ts'
import type { Boxy, Edges, End, Gesture, Grip, Leg, Point, Side, Tool } from './gesture.ts'
import { FLASH_MS, paintOverlay } from './overlay.ts'
import { AREA, MIN, around, boxy, middle, spin, within, zoneOf } from './shapes.ts'
import { align, resized, snap, type Magnet } from './snapping.ts'
import { Targets } from './targets.ts'

/** Turns mouse and keyboard input into commands. It never changes the document directly and always goes through sync.submit. */
export class Editor {
  tool: Tool = locked ? 'hand' : 'select'
  /** When on, the same tool stays active after drawing a shape. */
  locked = false
  selection = new Set<string>()
  /** The look of the next shape. It carries over the last styling chosen. */
  look: Look = { fill: 'none' }
  /** Hides the handles while text is being edited. */
  typing = false
  onChange = () => {}
  onEdit = (_id: string, _part?: Part) => {}
  onIcon = () => {}
  /** A thick line that merges several arrows was clicked. */
  onBundle = (_id: string, _at: Point) => {}
  /** Asks for a name on the spot and creates a new shape. */
  onDraw = (_center: Point, _shape: Boxy, _options: { from?: string; side?: Side; keepEmpty?: boolean }) => {}
  /** Takes borderless text that starts at that point. */
  onText = (_at: Point) => {}
  private gesture?: Gesture
  private hover?: string
  /** The group whose fold button is under the mouse */
  private toggle?: string
  /** Text under the mouse that can be edited with a double click */
  private words?: { id: string; part: Part | 'icon' }
  /** The draggable part of an arrow under the mouse */
  private leg?: Leg
  private bundle?: string
  private handle?: Point & { side: Side }
  private grip?: Grip
  private end?: End
  private guides: { x?: number; y?: number } = {}
  private space = false
  /** The last mouse position (in screen coordinates) and the modifier keys */
  private at: Point = { x: 0, y: 0 }
  private pressed: Point = { x: 0, y: 0 }
  private mods = { shift: false, alt: false, cmd: false }
  private flashes = new Map<string, number>()
  private cursors = new Map<string, { name: string } & Point>()
  private view: View
  private sync: SyncClient
  private canvas: HTMLCanvasElement
  private targets: Targets

  constructor(canvas: HTMLCanvasElement, view: View, sync: SyncClient) {
    this.canvas = canvas
    this.view = view
    this.sync = sync
    this.targets = new Targets(view, sync, this)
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
      if (this.targets.toggleAt(this.pointer)) return
      const on = this.targets.partAt(this.pointer)
      const hit = on?.id ?? this.targets.nodeAt(this.pointer)?.id ?? this.targets.hit(this.pointer, false)
      if (!hit) return this.onText(this.pointer)
      const part = on?.part
      if (isCard(this.targets.shown, hit) && part !== 'name' && part !== 'icon') return this.fold(hit)
      this.select(hit)
      if (part === 'icon') this.onIcon()
      else this.onEdit(hit, part)
    })
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        // With Shift, the mouse wheel scrolls sideways. macOS already does this by itself.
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
    // Moves made while holding an arrow key are applied once on release, so that one undo reverts them.
    canvas.addEventListener('keyup', (e) => {
      if (e.key === ' ') this.space = false
      else if (e.key.startsWith('Arrow') && this.gesture?.kind !== 'grow') this.settle()
      this.showCursor()
    })
    canvas.addEventListener('blur', () => {
      this.space = false
      this.settle()
    })
    // Pressing or releasing Shift or Alt during a drag takes effect without moving the mouse.
    for (const type of ['keydown', 'keyup'] as const) {
      addEventListener(type, (e) => {
        if (!['Shift', 'Alt', 'Meta', 'Control'].includes(e.key)) return
        this.read(e)
        if (!this.gesture) return
        if (this.gesture.kind === 'grow') return void (type === 'keyup' && !this.mods.cmd && this.up())
        if (e.key === 'Alt') e.preventDefault() // Keeps the focus from moving to the menu bar on Windows.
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

  /** The target when exactly one thing is selected */
  get selected() {
    return this.targets.selected
  }
  get picked() {
    return this.targets.picked
  }
  get bounds() {
    return this.targets.bounds
  }
  /** Decides which hint to show below the toolbar */
  get doing() {
    return this.gesture?.kind
  }

  setTool(tool: Tool) {
    if (locked) return
    this.tool = tool
    this.point(undefined)
    if (tool !== 'select' && tool !== 'hand') this.selection.clear()
    this.showCursor()
    this.onChange()
    this.view.repaint('overlay')
  }
  select(...ids: string[]) {
    // With a view link nothing can be done with a selection, so it only lights up.
    if (locked) return this.flash(...ids)
    this.selection = new Set(this.seen(ids))
    this.onChange()
    this.view.repaint('overlay')
  }
  /** Replaces what is inside a folded group with its card. Keeping something invisible selected could get it deleted unnoticed. */
  private seen(ids: Iterable<string>) {
    const { doc } = this.sync
    return [...ids].map((id) => standIn(doc, id)).filter((id) => !doc.edges[id] || this.targets.shown.edges[id])
  }
  /** Folds or unfolds the selected group, or the group around the selected shape. */
  fold(...picked: string[]) {
    const { nodes, groups } = this.sync.doc
    const ids = new Set((picked.length ? picked : [...this.selection]).flatMap((id) => (groups[id] ? id : (nodes[id]?.group ?? []))).filter(this.foldable))
    const folded = [...ids].some((id) => !groups[id]!.folded)
    if (locked) for (const id of ids) this.sync.foldHere(id, folded)
    else if (ids.size) this.run(...[...ids].map((id): Command => ({ type: 'update_group', id, folded })))
    this.point(undefined)
  }
  foldable = (id: string) => this.targets.foldable(id)

  selectAll = () => this.select(...this.targets.withLinks(Object.values(this.sync.doc.nodes)), ...[...this.targets.zones, ...this.targets.empty].map((z) => z.id))
  /** Selects what was right-clicked. If it is already part of the selection, the selection stays. */
  pick(e: MouseEvent) {
    this.cancel()
    this.read(e)
    const hit = this.targets.nodeAt(this.pointer)?.id ?? this.targets.hit(this.pointer) ?? this.targets.areaAt(this.pointer)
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
  /** Backs out one step at a time: the gesture, the tool, then the selection. */
  escape() {
    if (this.gesture) this.cancel()
    else if (this.tool !== 'select') this.setTool('select')
    else this.select()
  }

  /** Called when a new document arrives from the server. During a drag, the drag is applied again on top of it. */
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
    if (used.some((id) => !isEnd(doc, id)) || (g?.kind === 'rewire' && !doc.edges[g.edge.id])) this.gesture = undefined
    if (g?.kind === 'erase') for (const id of g.ids) if (!doc.nodes[id] && !doc.edges[id] && !doc.groups[id]) g.ids.delete(id)
    if ((g?.kind === 'connect' || g?.kind === 'rewire') && g.over && !isEnd(doc, g.over)) g.over = undefined
    this.oneByOne = change?.actor.kind === 'agent'
    this.preview()
    this.oneByOne = false
    if (change?.actor.kind === 'agent') {
      // Highlighting things that were merely pushed or fitted would hide what really changed. New things and what matters most stand out by themselves.
      for (const p of change.patches) if (p.op === 'merge' && Object.keys(p.value).some((key) => !['x', 'y', 'w', 'emphasis'].includes(key))) this.flash(p.id)
    }
    this.onChange()
    this.view.repaint('overlay')
  }

  private oneByOne = false

  /** Lights up the border briefly to show where it is. */
  flash(...ids: string[]) {
    const until = performance.now() + FLASH_MS
    for (const id of ids) this.flashes.set(standIn(this.sync.doc, id), until)
    this.view.repaint('overlay')
  }

  setCursor(id: string, name: string, at?: Point) {
    if (at) this.cursors.set(id, { name, x: at.x, y: at.y })
    else this.cursors.delete(id)
    this.view.repaint('overlay')
  }

  // ─ What the pointer is on ─────────────────────────────

  private get pointed() {
    return [this.hover, this.handle?.x, this.handle?.y, this.grip, this.end, this.toggle, this.words?.id, this.words?.part, this.leg?.edge.id, this.leg?.leg, this.bundle].join()
  }
  /** Remembers what is under the mouse and shows it with a border, connection points and the cursor shape. */
  private point(p: Point | undefined) {
    const px = 1 / this.view.camera.zoom
    const { doc } = this.sync
    const was = this.pointed
    this.toggle = p && this.targets.toggleAt(p)
    this.end = p && this.targets.ends.find(([, at]) => Math.hypot(at.x - p.x, at.y - p.y) <= 9 * px)?.[0]
    this.grip = p && this.targets.gripAt(p)
    const connects = this.tool === 'select' || this.tool === 'arrow'
    // Connection points are outside the box, so the box still counts as hovered on the way to them.
    const last = this.hover ? this.targets.endAt(this.hover) : undefined
    const near = p && last && within(p, boxOf(last), 24 * px) && !(last.frame && within(p, boxOf(last))) ? this.hover : undefined
    const over = p && connects && !this.grip && !this.end ? (this.tool === 'arrow' ? this.targets.dock(p)?.id : this.targets.hit(p)) : undefined
    this.hover = this.end ? undefined : this.grip ? near : over && doc.nodes[over] ? over : connects ? (near ?? over) : undefined
    this.handle =
      p && !this.grip && this.tool === 'select' && this.hover && this.targets.endAt(this.hover) ? this.targets.handlesOf(this.hover).find((h) => Math.hypot(h.x - p.x, h.y - p.y) < 10 * px) : undefined
    this.words = p && this.tool === 'select' && !this.grip && !this.end && !this.toggle && !this.handle ? this.targets.partAt(p) : undefined
    this.leg = p && this.tool === 'select' && !this.end && !this.toggle && over && doc.edges[over] ? this.targets.legAt(over, p) : undefined
    this.bundle = p && this.tool === 'select' && !over && !this.grip && !this.toggle && !this.handle ? this.targets.bundleAt(p) : undefined
    if (was === this.pointed) return
    this.showCursor()
    this.view.repaint('overlay')
  }

  private showCursor() {
    const g = this.gesture
    const sideways = (grip: Edges, angle: number) => {
      const base = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 }[grip]
      return ['ns', 'nesw', 'ew', 'nwse'][Math.round((base + angle) / 45) % 4] + '-resize'
    }
    const leg = g?.kind === 'bend' ? g.on : g ? undefined : this.leg
    const grip = g?.kind === 'resize' ? g.grip : g ? undefined : this.grip
    this.canvas.style.cursor =
      g?.kind === 'pan' || g?.kind === 'turn' || g?.kind === 'rewire'
        ? 'grabbing'
        : g?.kind === 'move'
          ? g.copy
            ? 'copy'
            : 'move'
          : !g && (this.space || (this.tool === 'hand' && !this.toggle))
            ? 'grab'
            : grip === 'turn' || (!g && this.end)
              ? 'grab'
              : !g && (this.toggle || this.bundle)
                ? 'pointer'
                : this.tool === 'text'
                  ? 'text'
                  : grip
                    ? sideways(grip, this.targets.frameOf(this.targets.shown)?.angle ?? 0)
                    : leg && this.tool === 'select'
                      ? leg.leg === 'label'
                        ? 'move'
                        : leg.points[leg.leg]![0] === leg.points[leg.leg + 1]![0]
                          ? 'ew-resize'
                          : 'ns-resize'
                      : this.tool !== 'select' || this.handle || g?.kind === 'connect'
                        ? 'crosshair'
                        : this.hover
                          ? 'move'
                          : 'default'
  }

  // ─ Press, drag and release ─────────────────────────────

  private startMove(start: Point, keys = false): Gesture | undefined {
    const nodes = this.targets.nodesIn(this.selection)
    const zones = this.targets.zones.filter((z) => this.selection.has(z.id)).map(({ id, bounds: box }) => ({ id, box }))
    const { doc, picked, within: inside, frames } = this.targets
    const whole = zones.length > 0 || picked.groups.length > 0
    const only = !picked.nodes.length && !zones.length
    const full = only ? new Set<string>() : this.targets.fullOf(nodes)
    const moving = new Set([...this.selection, ...full])
    const spans = Object.values(this.targets.shown.groups).flatMap(({ id, box }) => (box && inside(id, moving) ? [{ id, box }] : []))
    if (!nodes.length && !zones.length && !spans.length) return
    // Groups picked by themselves, or with all of their boxes, can go into another one.
    const asOne = only ? picked.groups : whole ? [] : Object.values(doc.groups).filter((g) => full.has(g.id) && !g.around)
    const lifted = asOne
      .filter((g) => !g.template && this.targets.takesAreas(g.id) && !inside(g.parent, moving))
      .map(({ id, parent }) => ({ id, parent, ...(!only && { bounds: around(nodes.filter((n) => isInside(doc, n, id)).map(boxOf)) }) }))
    const section = lifted[0] && sectionOfGroup(doc, lifted[0].id)
    const boxes = frames.filter(({ id }) => !inside(id, moving) && (!lifted.length || sectionOfGroup(doc, id) === section)).map(({ id, bounds }) => ({ id, bounds }))
    // When every box of a figure moves, its zones come along, so no box changes zones.
    const still = new Set(
      Object.values(doc.nodes)
        .filter((n) => nodes.length < 2 || !nodes.some((m) => m.id === n.id))
        .map((n) => sectionOf(doc, n)),
    )
    return {
      kind: 'move',
      nodes,
      zones,
      edges: this.targets.linksAmong(nodes),
      groups: this.targets.sectionsAmong(nodes),
      full,
      spans,
      lifted,
      start,
      boxes,
      areas: this.targets.zones.map(({ id, bounds }) => ({ id: zoneOf(id)!, bounds })).filter(({ id }) => still.has(zoneAt(id).section)),
      whole,
      keys,
      copy: false,
      ids: new Map(),
    }
  }

  /** Opens what is there to be opened: a group or a link. */
  private open(p: Point) {
    const toggle = this.targets.toggleAt(p)
    const linked = toggle ? undefined : Object.values(this.targets.shown.nodes).find((n) => n.link && within(p, this.targets.badgeOf(n)))
    if (toggle) this.fold(toggle)
    if (linked) window.open(linked.link, '_blank', 'noopener')
    return Boolean(toggle ?? linked)
  }

  private down(e: PointerEvent) {
    this.settle()
    const p = this.pointer
    const pan = () => void (this.gesture = { kind: 'pan', last: this.at })
    if (e.button === 1) return pan()
    if (e.button !== 0) return
    if (locked && this.open(p)) return
    if (this.space || this.tool === 'hand') return pan()
    this.point(p)
    const { tool } = this
    if (tool === 'arrow') {
      const from = this.targets.dock(p)
      if (from) this.gesture = { kind: 'connect', id: crypto.randomUUID(), from: from.id, side: this.targets.sideAt(from.id, p), at: p }
      return
    }
    if (tool === 'eraser') {
      this.gesture = { kind: 'erase', ids: new Set(), last: this.at }
      return this.track()
    }
    if (tool !== 'select') return void (this.gesture = { kind: 'draw', shape: tool, id: crypto.randomUUID(), start: snap(this.magnet(), p) })

    if (this.open(p)) return
    const end = this.end && this.sync.doc.edges[this.selected!]
    if (end) return void (this.gesture = { kind: 'rewire', edge: end, end: this.end!, at: p })
    const grip = this.targets.gripAt(p, e.pointerType === 'touch')
    const frame = this.targets.frameOf(this.targets.shown)
    if (grip && frame) {
      const { nodes } = this.picked
      if (grip === 'turn') this.gesture = { kind: 'turn', node: nodes[0]!, frame }
      else {
        const q = spin(p, middle(frame), -frame.angle)
        const edge = { x: grip.includes('w') ? frame.x : frame.x + frame.w, y: grip.includes('n') ? frame.y : frame.y + frame.h }
        this.gesture = { kind: 'resize', grip, nodes, zone: zoneOf(this.selected), group: zoneOf(this.selected) ? undefined : this.targets.framed, frame, hold: { x: q.x - edge.x, y: q.y - edge.y } }
      }
      return
    }
    if (this.handle) return void (this.gesture = { kind: 'connect', id: crypto.randomUUID(), from: this.hover!, side: this.targets.sided(this.hover!) ? this.handle.side : undefined, at: p })
    const hit = this.targets.hit(p)
    const marquee = () => void (this.gesture = { kind: 'marquee', start: p, at: p, base: e.shiftKey ? [...this.selection] : [], under: hit ?? this.targets.nodeAt(p)?.id ?? this.targets.areaAt(p) })
    // Even where shapes are dense, holding Cmd (Ctrl) selects an area instead of moving a shape.
    if (hit && this.mods.cmd) return marquee()
    if (!hit) {
      if (!e.shiftKey) this.select()
      // Dragging the view is natural with a finger. With a mouse, dragging empty space selects several things.
      return e.pointerType === 'touch' ? pan() : marquee()
    }
    if (e.shiftKey) {
      const next = new Set(this.selection)
      if (!next.delete(hit)) next.add(hit)
      return this.select(...next)
    }
    if (!this.selection.has(hit)) this.select(hit)
    const message = this.sync.doc.edges[hit]
    if (message && this.selection.size === 1 && messagesWith(this.targets.shown, message)) return void (this.gesture = { kind: 'order', edge: message })
    if (this.leg?.edge.id === hit && this.selection.size === 1) return void (this.gesture = { kind: 'bend', on: this.leg, start: p })
    this.gesture = this.startMove(p)
  }

  private lastCursor = 0
  /** Recomputes the current gesture from the mouse position and modifier keys. */
  private track() {
    const g = this.gesture
    if (!g) return
    const p = this.pointer
    const { shift, alt, cmd } = this.mods
    const moved = Math.hypot(this.at.x - this.pressed.x, this.at.y - this.pressed.y) >= 4
    this.guides = {}
    if (g.kind === 'grow') return
    if (g.kind === 'order') {
      const all = messagesWith(this.targets.shown, g.edge)!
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
    if (g.kind === 'bend') {
      if (!moved && !g.next) return
      const { edge, points } = g.on
      if (g.on.leg === 'label') g.next = { labelAt: spotFor(points, [g.on.from.x + p.x - g.start.x, g.on.from.y + p.y - g.start.y]) }
      else {
        const { leg } = g.on
        const axis = points[leg]![0] === points[leg + 1]![0] ? 0 : 1
        const want = axis ? p.y : p.x
        // Snaps when it lines up with a parallel part, so that a bend can be straightened again.
        const near = points.slice(1).flatMap((q, i) => (q[axis] === points[i]![axis] ? [q[axis]] : []))
        const line = cmd ? undefined : near.find((v) => Math.abs(v - want) < 7 / this.view.camera.zoom)
        g.next = { route: bend(this.targets.endAt(edge.from)!, this.targets.endAt(edge.to)!, points, leg, line ?? Math.round(want)) }
      }
      return this.preview()
    }
    if (g.kind === 'erase') {
      // Even a fast stroke does not skip the places it passed.
      const far = Math.hypot(this.at.x - g.last.x, this.at.y - g.last.y)
      const before = g.ids.size
      for (let d = Math.min(4, far); ; d += 4) {
        const k = far ? Math.min(1, d / far) : 1
        const id = this.targets.hit(this.view.toWorld(g.last.x + (this.at.x - g.last.x) * k, g.last.y + (this.at.y - g.last.y) * k))
        // Keeps erasing shapes from also erasing the zone behind them.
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
      const caught = Object.values(this.targets.shown.nodes).filter((n) => {
        const b = boxOf(n)
        return b.x >= area.x && b.y >= area.y && b.x + b.w <= area.x + area.w && b.y + b.h <= area.y + area.h
      })
      const areas = [...this.targets.zones, ...this.targets.empty].filter(({ bounds: b }) => b.x >= area.x && b.y >= area.y && b.x + b.w <= area.x + area.w && b.y + b.h <= area.y + area.h)
      return this.select(...g.base, ...this.targets.withLinks(caught), ...areas.map((z) => z.id))
    }
    if (g.kind === 'connect' || g.kind === 'rewire') {
      const [was, on] = [g.over, g.onto]
      const other = g.kind === 'connect' ? g.from : g.edge[g.end === 'from' ? 'to' : 'from']
      const over = this.targets.dock(p, other)?.id
      g.at = p
      g.over = over === other ? undefined : over
      g.onto = g.over ? this.targets.sideAt(g.over, p) : undefined
      // The real path is recomputed only when the target shape or its side changes. A detached arrow is hidden at its old place.
      return g.over !== was || g.onto !== on || (g.kind === 'rewire' && !g.over && this.view.doc?.edges[g.edge.id]) ? this.preview() : this.view.repaint('overlay')
    }
    if (g.kind === 'draw') {
      if (g.shape === 'text') return
      if (!moved && !g.box) return
      const q = snap(this.magnet(), p)
      let [dx, dy] = [q.x - g.start.x, q.y - g.start.y]
      // Shift makes width and height equal, and Alt uses the starting point as the center.
      if (shift) {
        const side = Math.max(Math.abs(dx), Math.abs(dy))
        ;[dx, dy] = [side * (dx < 0 ? -1 : 1), side * (dy < 0 ? -1 : 1)]
      }
      const [w, h] = [Math.max(MIN, Math.abs(dx) * (alt ? 2 : 1)), Math.max(MIN, Math.abs(dy) * (alt ? 2 : 1))]
      const [x, y] = alt ? [g.start.x - w / 2, g.start.y - h / 2] : [dx < 0 ? g.start.x - w : g.start.x, dy < 0 ? g.start.y - h : g.start.y]
      g.box = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
    } else if (g.kind === 'resize') {
      if (!moved && !g.next) return
      g.next = resized(this.magnet(g.nodes), g, p, this.mods)
    } else if (g.kind === 'turn') {
      const c = middle(g.frame)
      const angle = (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI + 90
      const square = Math.round(angle / 90) * 90
      // With Shift it rotates in steps of 15 degrees, and otherwise snaps only near straight angles.
      g.angle = shift ? Math.round(angle / 15) * 15 : !cmd && Math.abs(angle - square) < 3 ? square : Math.round(angle)
    } else {
      if (g.keys || (!g.by && !moved)) return // A slight shake of the hand during a click does not count as a move.
      g.copy = alt
      let by = { x: p.x - g.start.x, y: p.y - g.start.y }
      // With Shift it moves only in the direction moved most.
      const lock = shift ? (Math.abs(by.x) >= Math.abs(by.y) ? 'y' : 'x') : undefined
      if (lock) by = { ...by, [lock]: 0 }
      by = align(this.magnet(g.nodes), [...g.nodes.map(boxOf), ...g.zones.map((z) => z.box), ...g.spans.map((s) => s.box)], by, lock)
      this.moveBy(g, by)
    }
    this.showCursor()
    this.preview()
  }

  private moveBy(g: Gesture & { kind: 'move' }, by: Point) {
    g.by = { x: Math.round(by.x), y: Math.round(by.y) }
    // A group is large, so the pointer tells where it goes. Boxes go where they land themselves.
    if (this.view.scene.shapes.some((s) => s.kind === 'group' && s.id === g.lifted[0]?.id)) g.into = g.boxes.findLast((b) => within(this.pointer, b.bounds))?.id
  }
  private magnet(skip: Node[] = []): Magnet {
    const { shown, doc } = this.targets
    const ids = new Set(skip.map((n) => standIn(doc, n.id)))
    const lines = (axis: 'x' | 'y') =>
      Object.values(shown.nodes).flatMap((n) => {
        if (ids.has(n.id)) return []
        const b = boxOf(n)
        return axis === 'x' ? [b.x + b.w / 2, b.x, b.x + b.w] : [b.y + b.h / 2, b.y, b.y + b.h]
      })
    return { lines, reach: this.mods.cmd ? 0 : 7 / this.view.camera.zoom, guides: this.guides }
  }
  private preview() {
    const commands = commandsFor(this.targets, this.look, this.gesture, false)
    if (commands.length) this.show(...commands)
    else this.view.show(this.sync.doc, !this.gesture, this.oneByOne)
    this.view.repaint('overlay')
  }
  /** Shown on screen without saving, while choosing a color or dragging the opacity. */
  show(...commands: Command[]) {
    const { doc, self } = this.sync
    const next = execute(doc, unfoldedMoves(doc, commands), self)
    foldingOf(next, doc)
    this.view.show(next)
  }

  private up() {
    const g = this.gesture
    if (!g) return
    if (g.kind === 'draw' && g.shape === 'area') g.box ??= { x: Math.round(g.start.x - AREA.w / 2), y: Math.round(g.start.y - AREA.h / 2), ...AREA }
    const commands = commandsFor(this.targets, this.look, g, true)
    this.gesture = undefined
    this.guides = {}
    if (commands.length) this.run(...commands)
    if (g.kind === 'draw') {
      const center = this.pointer
      if (!this.locked) this.setTool('select')
      if (g.shape === 'area') this.sync.doc.groups[g.id] && (this.select(g.id), this.onEdit(g.id))
      else if (g.box) this.select(g.id)
      else if (g.shape !== 'text') this.onDraw(center, g.shape, { keepEmpty: true })
      else {
        // Clicking a shape edits its text.
        const on = this.targets.nodeAt(center)
        if (on) this.onEdit(on.id)
        else this.onText(center)
      }
    } else if (g.kind === 'move' && g.copy && g.by) this.select(...g.nodes.map((n) => g.ids.get(n.id)!))
    else if (g.kind === 'marquee' && Math.hypot(this.at.x - this.pressed.x, this.at.y - this.pressed.y) < 4) {
      const line = this.targets.bundleAt(this.pointer)
      if (line) this.onBundle(line, this.at)
      else if (g.under) this.select(...g.base, g.under)
    } else if (g.kind === 'connect') {
      if (this.tool === 'arrow' && !this.locked) this.setTool('select')
      const from = this.targets.endAt(g.from)!
      if (g.over) this.select(g.id)
      // Dropping on empty space creates a new box there and connects it.
      else if (!within(g.at, boxOf(from), 40)) this.onDraw(g.at, boxy(from), { from: g.from, side: g.side })
    } else if (g.kind === 'grow') this.select(g.ids[0]!.node)
    else if ((g.kind === 'rewire' || g.kind === 'erase') && !commands.length) this.view.show(this.sync.doc)
    this.point(this.pointer)
    this.showCursor()
    this.onChange()
    this.view.repaint('overlay')
  }

  // ─ Keyboard ─────────────────────────────

  private nudge(dx: number, dy: number) {
    const g = this.gesture ?? (this.gesture = this.startMove({ x: 0, y: 0 }, true))
    if (g?.kind !== 'move' || !g.keys) return
    this.moveBy(g, { x: (g.by?.x ?? 0) + dx, y: (g.by?.y ?? 0) + dy })
    this.preview()
  }
  private settle() {
    if (this.gesture?.kind === 'grow' || (this.gesture?.kind === 'move' && this.gesture.keys)) this.up()
  }
  removal = (picked: Iterable<string>) => removalOf(this.targets, picked)

  /** Pressing arrow keys repeatedly while holding Cmd (Ctrl) adds branches, applied at once on release. */
  private grow(way: [number, number]) {
    const from = this.targets.shown.nodes[this.selected ?? '']
    if (!from || (this.gesture && this.gesture.kind !== 'grow')) return
    const was = this.gesture?.way.join() === way.join() ? this.gesture.ids : []
    const g: Gesture = { kind: 'grow', from, way, ids: [...was, { node: crypto.randomUUID(), edge: crypto.randomUUID() }] }
    this.gesture = g
    this.preview()
    this.view.reveal(around(g.ids.map(({ node }) => boxOf(visible(this.view.doc!).nodes[node]!))))
    this.onChange()
  }
  /** Moves the selection to a shape in that direction, preferring one connected by an arrow. */
  private walk([dx, dy]: [number, number]) {
    const { nodes, edges } = this.targets.shown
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
    const nodes = this.targets.nodesIn(this.selection)
    return nodes.length || this.picked.groups.some((g) => g.box)
      ? { nodes: nodes.map((n) => this.sync.doc.nodes[n.id]!), edges: this.targets.linksAmong(nodes), groups: this.targets.sectionsAmong(nodes) }
      : undefined
  }
  /** Where to paste. If the mouse is off screen, the middle of the screen. */
  get spot(): Point {
    return this.view.has(this.at) ? this.pointer : this.view.toWorld(this.view.size.w / 2, this.view.size.h / 2)
  }
  /** Pastes at the mouse. Duplicating puts the copy slightly to the side. */
  paste(clip: Clip, beside = false) {
    const ids = new Map<string, string>()
    const c = middle(around([...clip.nodes.map(boxOf), ...(clip.groups ?? []).flatMap((g) => g.box ?? [])]))
    const p = this.spot
    this.run(...cloneOf(clip, beside ? copiedBy(clip.nodes, { x: 24, y: 24 }, this.sync.doc).by : { x: p.x - c.x, y: p.y - c.y }, ids, this.sync.doc))
    const { nodes, groups } = this.sync.doc
    const [boxes, outer] = [clip.nodes, (clip.groups ?? []).filter((g) => !clip.groups!.some((o) => o.id === g.parent))].map((all) => all.flatMap(({ id }) => ids.get(id) ?? []))
    this.select(...(boxes!.length ? boxes!.filter((id) => nodes[id]) : outer!.filter((id) => groups[id])))
  }

  /** What a person draws or pastes goes into the group where it lands, just like a box dropped there. */
  private housed = (c: Command): Command => {
    if (c.type !== 'add_node' || c.x === undefined || c.y === undefined || c.group || c.in) return c
    const box = boxOf({ ...c, x: c.x, y: c.y } as Node)
    const group = this.targets.homeOf(box)
    const circles = c.set || c.shape === 'ellipse' ? [] : this.targets.circlesAt(middle(box), group)
    return { ...c, ...(group && { group }), ...(circles.length && { in: circles }) }
  }
  run(...commands: Command[]) {
    if (locked) return
    commands = commands.map(this.housed)
    try {
      this.sync.submit(...unfoldedMoves(this.sync.doc, commands))
    } catch (error) {
      console.warn(error)
      this.view.show(this.sync.doc)
    }
  }

  paint = (ctx: CanvasRenderingContext2D) => {
    const { tool, selection, typing, gesture, hover, toggle, words, leg, bundle, handle, grip, end, guides, flashes, cursors } = this
    return paintOverlay(ctx, this.view, this.targets, { tool, selection, typing, gesture, hover, toggle, words, leg, bundle, handle, grip, end, guides, flashes, cursors })
  }
}
