import { zoneAt, boxOf, isCard, portOf, visible, type Box, type Part } from '@chatdraw/core'
import { measure, pathOf } from '../canvas/renderer.ts'
import { calm, type View } from '../canvas/view.ts'
import type { End, Frame, Gesture, Grip, Leg, Point, Tool } from './gesture.ts'
import { PRESET, boxy, landing, middle, within } from './shapes.ts'
import type { Targets } from './targets.ts'

const SELECT = '#2f5fe0'
export const FLASH_MS = 1600

/** The editor state needed to draw the selection */
interface Overlay {
  tool: Tool
  selection: Set<string>
  typing: boolean
  gesture?: Gesture
  hover?: string
  toggle?: string
  leg?: Leg
  bundle?: string
  words?: { id: string; part: Part | 'icon' }
  handle?: Point
  grip?: Grip
  end?: End
  guides: { x?: number; y?: number }
  flashes: Map<string, number>
  cursors: Map<string, { name: string } & Point>
}

/** Draws borders and handles of the selection, guides and other people's cursors. Returns true if it must be drawn again. */
export function paintOverlay(ctx: CanvasRenderingContext2D, view: View, targets: Targets, state: Overlay): boolean {
  const doc = visible(view.doc!)
  const isNode = (id: string) => Boolean(doc.nodes[id]) && !isCard(doc, id)
  const px = 1 / view.camera.zoom
  const now = performance.now()
  const g = state.gesture
  const ring = (n: Box, color: string, gap: number, width: number) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width * px
    ctx.beginPath()
    ctx.roundRect(n.x - gap * px, n.y - gap * px, n.w + gap * 2 * px, n.h + gap * 2 * px, 3 * px)
    ctx.stroke()
  }
  // During a transition, the borders move together with the boxes.
  const shift = (id: string) => view.poseOf({ id, kind: 'node' }) ?? { dx: 0, dy: 0 }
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
    const f = targets.frameOf(doc, [id])!
    const { dx, dy } = shift(id)
    const at = { ...f, x: f.x + dx, y: f.y + dy }
    outlined(at, () => ring(at, color, gap, width))
  }
  const groupBox = (id: string) => view.scene.shapes.find((s) => ['group', 'outline', 'zone'].includes(s.kind) && s.id === id)?.bounds
  const trace = (id: string, color: string) => {
    const shape = view.scene.shapes.find((s) => s.kind === 'edge' && s.id === id)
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

  for (const [id, until] of state.flashes) {
    const left = (until - now) / FLASH_MS
    if (left <= 0) {
      state.flashes.delete(id)
      continue
    }
    ctx.globalAlpha = calm.matches ? 0.6 : left
    if (isNode(id)) ringNode(id, view.scene.theme.color.accent, 5, 2.5)
    else if (isCard(doc, id)) ring(groupBox(id)!, view.scene.theme.color.accent, 5, 2.5)
    else if (doc.edges[id]) trace(id, view.scene.theme.color.accent)
  }
  ctx.globalAlpha = 1

  for (const n of Object.values(doc.nodes)) {
    if (!n.link) continue
    const b = targets.badgeOf(n)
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

  if (state.hover && !g && !state.selection.has(state.hover)) {
    ctx.globalAlpha = 0.45
    const box = groupBox(state.hover)
    if (isNode(state.hover)) ringNode(state.hover, SELECT, 3, 1)
    else if (box) ring(box, SELECT, 3, 1)
    else if (doc.edges[state.hover]) trace(state.hover, SELECT)
    ctx.globalAlpha = 1
  }

  if (state.bundle && !g) {
    ctx.globalAlpha = 0.45
    trace(state.bundle, SELECT)
    ctx.globalAlpha = 1
  }

  // A faint underline shows that the text can be edited in place.
  const words = g || state.typing ? undefined : view.scene.shapes.find((s) => s.id === state.words?.id && s.kind !== 'area')
  if (words) {
    const { turned, x, y } = words
    ctx.save()
    if (turned) {
      ctx.translate(turned.cx, turned.cy)
      ctx.rotate((turned.angle * Math.PI) / 180)
      ctx.translate(-turned.cx, -turned.cy)
    }
    ctx.globalAlpha = 0.45
    ctx.lineWidth = px
    for (const p of words.prims) {
      if (p.kind !== 'text' || p.part !== state.words!.part) continue
      const { w } = measure(p, view.scene.theme.font.family)
      const from = x + p.x - (p.align === 'middle' ? w / 2 : 0)
      ctx.strokeStyle = p.color
      ctx.beginPath()
      ctx.moveTo(from, y + p.y + p.size * 0.6)
      ctx.lineTo(from + w, y + p.y + p.size * 0.6)
      ctx.stroke()
    }
    ctx.restore()
  }

  const chosen = g?.kind === 'move' && g.copy ? g.nodes.map((n) => g.ids.get(n.id)!) : g?.kind === 'draw' ? [g.id] : [...state.selection]
  const nodes = chosen.filter(isNode)
  for (const id of chosen) {
    const box = isNode(id) ? undefined : groupBox(id)
    if (nodes.length > 1 && isNode(id)) ringNode(id, SELECT, 2, 1)
    else if (box) id === targets.framed || ring(box, SELECT, 4, 1.5)
    else if (doc.edges[id]) {
      ctx.globalAlpha = 0.35
      trace(id, SELECT)
      ctx.globalAlpha = 1
    }
  }
  // While editing text, the input takes its place.
  const single = targets.framed && !(g?.kind === 'move' && g.copy)
  const frame = single ? targets.frameOf(doc) : targets.picked.zones.length || (state.typing && nodes.some((id) => doc.nodes[id]!.shape === 'text')) ? undefined : targets.frameOf(doc, nodes)
  if (frame) {
    const { dx, dy } = nodes.length === 1 ? shift(nodes[0]!) : { dx: 0, dy: 0 }
    const at = { ...frame, x: frame.x + dx, y: frame.y + dy }
    if (nodes.length > 1) ctx.setLineDash([4 * px, 4 * px])
    outlined(at, () => ring(at, SELECT, 5, 1.2))
    ctx.setLineDash([])
    if (!g && !state.typing && state.tool === 'select' && (!targets.picked.groups.length || targets.framed)) {
      for (const [grip, p] of targets.gripsOf(at)) {
        if (grip === 'turn') dot(p, 5, state.grip === 'turn')
        else {
          const r = 4.5 * px
          const here = { x: p.x - r, y: p.y - r, w: r * 2, h: r * 2, angle: frame.angle }
          outlined(here, () => {
            ctx.beginPath()
            ctx.roundRect(here.x, here.y, here.w, here.h, 2.5 * px)
            ctx.fillStyle = state.grip === grip ? SELECT : '#fff'
            ctx.strokeStyle = SELECT
            ctx.lineWidth = 1.5 * px
            ctx.fill()
            ctx.stroke()
          })
        }
      }
    }
    // Shows the size or angle as a number while dragging.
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

  const dotted = state.tool === 'select' && !g && !state.typing ? state.hover : undefined
  if (dotted && targets.endAt(dotted)) for (const h of targets.handlesOf(dotted)) dot(h, state.handle?.x === h.x && state.handle.y === h.y ? 6 : 3.5, state.handle?.x === h.x && state.handle.y === h.y)

  // The fold button is not part of the diagram, so it is left out of exported images.
  if (!g && !state.typing)
    for (const { id, x, y, r } of targets.toggles) {
      const { color } = view.scene.theme
      const active = state.toggle === id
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
    const into = new Set<string | undefined>()
    for (const l of g.lifted) {
      const id = l.bounds ? landing(g, l.bounds).into : g.into
      if (id !== l.parent) into.add(id)
    }
    if (!g.whole)
      for (const n of g.nodes) {
        const to = landing(g, boxOf(n))
        if (!g.full.has(n.group!) && to.into !== n.group) into.add(to.into)
        if (to.zone !== undefined && zoneAt(to.zone).zone !== n.zone) into.add(to.zone)
      }
    for (const { id, bounds } of [...g.boxes, ...g.areas]) if (into.has(id)) ring(bounds, SELECT, 0, 2)
  }
  if (state.guides.x !== undefined || state.guides.y !== undefined) {
    const a = view.toWorld(0, 0)
    const b = view.toWorld(view.size.w, view.size.h)
    ctx.strokeStyle = SELECT
    ctx.lineWidth = px
    ctx.setLineDash([4 * px, 4 * px])
    ctx.beginPath()
    if (state.guides.x !== undefined) (ctx.moveTo(state.guides.x, a.y), ctx.lineTo(state.guides.x, b.y))
    if (state.guides.y !== undefined) (ctx.moveTo(a.x, state.guides.y), ctx.lineTo(b.x, state.guides.y))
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
    const from = targets.endAt(fixed)!
    // Over a shape the actual arrow is already drawn, so only the target shape is marked.
    if (g.over) {
      if (isNode(g.over)) ringNode(g.over, SELECT, 4, 1.5)
      else ring(groupBox(g.over)!, SELECT, 4, 1.5)
      if (targets.sided(g.over))
        for (const side of ['l', 'r', 't', 'b'] as const) {
          const [x, y] = portOf(targets.endAt(g.over)!, side, 0)
          dot({ x, y }, g.onto === side ? 6.5 : 3.5, g.onto === side)
        }
    } else {
      const start = targets.portNear(fixed, g.at)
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
  // A small dot marks the middle of a part that can be dragged.
  const path = (!g || g.kind === 'bend') && !state.typing && targets.selected ? targets.pathOf(targets.selected) : undefined
  path?.points.slice(1).forEach(([x, y], i) => {
    const [px_, py] = path.points[i]!
    if (Math.hypot(x - px_, y - py) < 40 * px) return
    const active = (g?.kind === 'bend' ? undefined : state.leg?.edge.id === path.edge.id && state.leg.leg) === i
    dot({ x: (x + px_) / 2, y: (y + py) / 2 }, active ? 5 : 3.5, active)
  })
  if (!g && !state.typing) for (const [end, p] of targets.ends) dot(p, state.end === end ? 6.5 : 5, state.end === end)
  for (const c of state.cursors.values()) {
    ctx.fillStyle = '#555'
    ctx.beginPath()
    ctx.moveTo(c.x, c.y)
    ctx.lineTo(c.x + 4 * px, c.y + 14 * px)
    ctx.lineTo(c.x + 12 * px, c.y + 9 * px)
    ctx.fill()
    ctx.font = `${11 * px}px 'Pretendard Variable', sans-serif`
    ctx.fillText(c.name, c.x + 12 * px, c.y + 22 * px)
  }
  return state.flashes.size > 0
}
