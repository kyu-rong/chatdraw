import { bend, boxOf, execute, foldingOf, isCard, messagesWith, spotFor, standIn, unfoldedMoves, visible, zoneBoxes, type Change, type Command, type Look, type Node, type Part } from '@any-draw/core'
import type { View } from '../canvas/view.ts'
import { isMac } from '../shared/dom.ts'
import type { SyncClient } from '../shared/sync.ts'
import { cloneOf, type Clip } from './clip.ts'
import { commandsFor, removalOf } from './commands.ts'
import type { Boxy, Edges, End, Gesture, Grip, Leg, Point, Tool } from './gesture.ts'
import { FLASH_MS, paintOverlay } from './overlay.ts'
import { MIN, around, boxy, middle, spin, within, zoneOf } from './shapes.ts'
import { align, resized, snap, type Magnet } from './snapping.ts'
import { Targets } from './targets.ts'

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
  onEdit = (_id: string, _part?: Part) => {}
  onIcon = () => {}
  /** 여러 선을 합친 굵은 선을 눌렀다. */
  onBundle = (_id: string, _at: Point) => {}
  /** 그 자리에 이름을 받아 새 도형을 만든다. */
  onDraw = (_center: Point, _shape: Boxy, _options: { from?: string; keepEmpty?: boolean }) => {}
  /** 그 자리에서 시작하는 테두리 없는 글자를 받는다. */
  onText = (_at: Point) => {}
  private gesture?: Gesture
  private hover?: string
  /** 마우스 아래에 있는 접기 단추의 그룹 */
  private toggle?: string
  /** 마우스 아래에 있는, 두 번 누르면 고칠 수 있는 글자 */
  private words?: { id: string; part: Part | 'icon' }
  /** 마우스 아래에 있는, 끌 수 있는 선의 부분 */
  private leg?: Leg
  private bundle?: string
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
    return this.targets.selected
  }
  get picked() {
    return this.targets.picked
  }
  get bounds() {
    return this.targets.bounds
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
    return [...ids].map((id) => standIn(doc, id)).filter((id) => !doc.edges[id] || this.targets.shown.edges[id])
  }
  /** 고른 그룹이나 고른 도형을 감싼 그룹을 접거나 편다. */
  fold(...picked: string[]) {
    const { nodes, groups } = this.sync.doc
    const ids = new Set((picked.length ? picked : [...this.selection]).flatMap((id) => (groups[id] ? id : (nodes[id]?.group ?? []))).filter(this.foldable))
    const folded = [...ids].some((id) => !groups[id]!.folded)
    if (ids.size) this.run(...[...ids].map((id): Command => ({ type: 'update_group', id, folded })))
    this.point(undefined)
  }
  foldable = (id: string) => this.targets.foldable(id)

  selectAll = () => this.select(...this.targets.withLinks(Object.values(this.sync.doc.nodes)), ...this.targets.zones.map((z) => z.id))
  /** 오른쪽 클릭한 것을 고른다. 이미 고른 것 위라면 선택을 그대로 둔다. */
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
      // 자리만 밀린 것까지 강조하면 무엇이 새로 생겼는지 알 수 없다.
      for (const p of change.patches) if (p.op === 'put' || (p.op === 'merge' && Object.keys(p.value).some((key) => key !== 'x' && key !== 'y'))) this.flash(p.id)
    }
    this.onChange()
    this.view.repaint('overlay')
  }

  /** 잠깐 테두리를 밝혀 어디에 있는지 알린다. */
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

  // ─ 무엇을 가리키는지 ─────────────────────────────

  private get pointed() {
    return [this.hover, this.handle?.x, this.handle?.y, this.grip, this.end, this.toggle, this.words?.id, this.words?.part, this.leg?.edge.id, this.leg?.leg, this.bundle].join()
  }
  /** 마우스 아래에 있는 것을 기억해 테두리와 연결점, 커서 모양으로 알려 준다. */
  private point(p: Point | undefined) {
    const px = 1 / this.view.camera.zoom
    const { doc } = this.sync
    const was = this.pointed
    this.toggle = p && this.targets.toggleAt(p)
    this.end = p && this.targets.ends.find(([, at]) => Math.hypot(at.x - p.x, at.y - p.y) <= 9 * px)?.[0]
    this.grip = p && this.targets.gripAt(p)
    const connects = this.tool === 'select' || this.tool === 'arrow'
    // 연결점은 박스 바깥에 있으므로, 그쪽으로 옮겨 가는 동안에도 박스를 가리킨 것으로 본다.
    const near = p && this.hover && doc.nodes[this.hover] && within(p, boxOf(this.targets.shown.nodes[this.hover]!), 24 * px) ? this.hover : undefined
    const over = p && connects && !this.grip && !this.end ? (this.tool === 'arrow' ? this.targets.dock(p)?.id : this.targets.hit(p)) : undefined
    this.hover = this.end ? undefined : this.grip ? near : over && doc.nodes[over] ? over : connects ? (near ?? over) : undefined
    this.handle =
      p && !this.grip && this.tool === 'select' && this.hover && doc.nodes[this.hover] ? this.targets.handlesOf(this.hover).find((h) => Math.hypot(h.x - p.x, h.y - p.y) < 10 * px) : undefined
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
          : !g && (this.space || this.tool === 'hand')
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

  // ─ 누르고, 끌고, 놓기 ─────────────────────────────

  private startMove(start: Point, keys = false): Gesture | undefined {
    const nodes = this.targets.nodesIn(this.selection)
    const zones = this.targets.zones.filter((z) => this.selection.has(z.id)).map(({ id, bounds: box }) => ({ id, box }))
    if (!nodes.length && !zones.length) return
    const boxes = this.view.scene.shapes.filter((s) => s.kind === 'group' && !isCard(this.targets.shown, s.id)).map(({ id, bounds }) => ({ id, bounds }))
    return {
      kind: 'move',
      nodes,
      zones,
      edges: this.targets.linksAmong(nodes),
      groups: this.targets.sectionsAmong(nodes),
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
      const from = this.targets.dock(p)
      if (from) this.gesture = { kind: 'connect', id: crypto.randomUUID(), from: from.id, at: p }
      return
    }
    if (tool === 'eraser') {
      this.gesture = { kind: 'erase', ids: new Set(), last: this.at }
      return this.track()
    }
    if (tool !== 'select') return void (this.gesture = { kind: 'draw', shape: tool, id: crypto.randomUUID(), start: snap(this.magnet(), p) })

    const toggle = this.targets.toggleAt(p)
    if (toggle) return this.fold(toggle)
    const linked = Object.values(this.targets.shown.nodes).find((n) => n.link && within(p, this.targets.badgeOf(n)))
    if (linked) return void window.open(linked.link, '_blank', 'noopener')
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
        this.gesture = { kind: 'resize', grip, nodes, zone: zoneOf(this.selected), frame, hold: { x: q.x - edge.x, y: q.y - edge.y } }
      }
      return
    }
    if (this.handle) return void (this.gesture = { kind: 'connect', id: crypto.randomUUID(), from: this.hover!, at: p })
    const hit = this.targets.hit(p)
    const marquee = () => void (this.gesture = { kind: 'marquee', start: p, at: p, base: e.shiftKey ? [...this.selection] : [], under: hit ?? this.targets.nodeAt(p)?.id ?? this.targets.areaAt(p) })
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
    if (message && this.selection.size === 1 && messagesWith(this.targets.shown, message)) return void (this.gesture = { kind: 'order', edge: message })
    if (this.leg?.edge.id === hit && this.selection.size === 1) return void (this.gesture = { kind: 'bend', on: this.leg, start: p })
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
        // 나란한 다른 부분과 줄이 맞으면 붙어서, 꺾인 곳을 다시 펼 수 있다.
        const near = points.slice(1).flatMap((q, i) => (q[axis] === points[i]![axis] ? [q[axis]] : []))
        const line = cmd ? undefined : near.find((v) => Math.abs(v - want) < 7 / this.view.camera.zoom)
        const { nodes } = this.targets.shown
        g.next = { route: bend(nodes[edge.from]!, nodes[edge.to]!, points, leg, line ?? Math.round(want)) }
      }
      return this.preview()
    }
    if (g.kind === 'erase') {
      // 빠르게 문질러도 지나온 자리를 건너뛰지 않는다.
      const far = Math.hypot(this.at.x - g.last.x, this.at.y - g.last.y)
      const before = g.ids.size
      for (let d = Math.min(4, far); ; d += 4) {
        const k = far ? Math.min(1, d / far) : 1
        const id = this.targets.hit(this.view.toWorld(g.last.x + (this.at.x - g.last.x) * k, g.last.y + (this.at.y - g.last.y) * k))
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
      const caught = Object.values(this.targets.shown.nodes).filter((n) => {
        const b = boxOf(n)
        return b.x >= area.x && b.y >= area.y && b.x + b.w <= area.x + area.w && b.y + b.h <= area.y + area.h
      })
      const areas = this.targets.zones.filter(({ bounds: b }) => b.x >= area.x && b.y >= area.y && b.x + b.w <= area.x + area.w && b.y + b.h <= area.y + area.h)
      return this.select(...g.base, ...this.targets.withLinks(caught), ...areas.map((z) => z.id))
    }
    if (g.kind === 'connect' || g.kind === 'rewire') {
      const was = g.over
      const other = g.kind === 'connect' ? g.from : g.edge[g.end === 'from' ? 'to' : 'from']
      const over = this.targets.dock(p)?.id
      g.at = p
      g.over = over === other ? undefined : over
      // 이어질 도형이 바뀔 때만 실제 경로를 다시 계산한다. 떼어 낸 화살표는 원래 자리에서 숨긴다.
      return g.over !== was || (g.kind === 'rewire' && !g.over && this.view.doc?.edges[g.edge.id]) ? this.preview() : this.view.repaint('overlay')
    }
    if (g.kind === 'draw') {
      if (g.shape === 'text') return
      if (!moved && !g.box) return
      const q = snap(this.magnet(), p)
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
      g.next = resized(this.magnet(g.nodes), g, p, this.mods)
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
      by = align(this.magnet(g.nodes), [...g.nodes.map(boxOf), ...g.zones.map((z) => z.box)], by, lock)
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
    const commands = commandsFor(this.targets, this.look, g, true)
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
      const from = this.targets.shown.nodes[g.from]!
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
  removal = (picked: Iterable<string>) => removalOf(this.targets, picked)

  /** Cmd(Ctrl)를 누른 채 방향키를 거듭 누르면 가지가 늘어나고, 손을 떼면 한 번에 반영한다. */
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
  /** 그 방향에 있는 도형으로 선택을 옮긴다. 선으로 이어진 것을 먼저 고른다. */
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
    return nodes.length ? { nodes, edges: this.targets.linksAmong(nodes), groups: this.targets.sectionsAmong(nodes) } : undefined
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

  paint = (ctx: CanvasRenderingContext2D) => {
    const { tool, selection, typing, gesture, hover, toggle, words, leg, bundle, handle, grip, end, guides, flashes, cursors } = this
    return paintOverlay(ctx, this.view, this.targets, { tool, selection, typing, gesture, hover, toggle, words, leg, bundle, handle, grip, end, guides, flashes, cursors })
  }
}
