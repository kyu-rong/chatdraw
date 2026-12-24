import { Grid } from './grid.ts'
import { boxOf, cornerOf, sizeOf, type Box, type Pt } from './geometry.ts'
import { groupBoxes } from './layout.ts'
import { stacked, type Doc, type Edge, type Look, type Node } from './model.ts'
import { routeEdges } from './router.ts'
import { templateOf } from './templates.ts'
import { fills, scribble, strokes, themeOf, type Theme } from './themes.ts'

/** 렌더러가 아는 유일한 어휘. Canvas든 SVG든 이 세 가지만 그릴 줄 알면 된다. */
export type Prim =
  | { kind: 'path'; d: string; stroke?: string; fill?: string; width?: number; dash?: number[] }
  | { kind: 'text'; x: number; y: number; text: string; size: number; weight: number; color: string; align: 'start' | 'middle' }
  | { kind: 'icon'; x: number; y: number; size: number; icon: string }

/** prims의 좌표는 (x, y)를 원점으로 한다. 그래서 노드를 옮겨도 prims를 다시 만들지 않는다. */
export interface Shape {
  id: string
  kind: 'zone' | 'group' | 'edge' | 'node'
  x: number
  y: number
  bounds: Box
  prims: Prim[]
  /** 0에서 1. 없으면 1이다. */
  opacity?: number
  /** (cx, cy)를 중심으로 돌린다. 좌표는 x, y와 같은 기준이다. */
  turned?: { angle: number; cx: number; cy: number }
}

export interface Scene {
  theme: Theme
  shapes: Shape[]
  bounds: Box
}

const seedOf = (text: string) => {
  let h = 7
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0
  return (Math.abs(h) % 100000) + 1
}

/** 서버와 브라우저의 결과가 같아야 하므로 글자 폭은 실측하지 않고 넉넉하게 어림한다. */
export const textWidth = (text: string, size: number) =>
  [...text].reduce((w, ch) => w + (/[\u1100-\uffff]/.test(ch) ? 0.95 : /[A-Z@%&MW]/.test(ch) ? 0.7 : 0.56), 0) * size

/** 이모지나 결합 문자를 중간에서 자르지 않도록 사람이 보는 글자 단위로 나눈다. */
const segmenter = new Intl.Segmenter()
const graphemes = (text: string) => Array.from(segmenter.segment(text), (s) => s.segment)
/** 띄어쓰기 없이 쓰는 문자(중국어, 일본어, 태국어 등)는 단어 중간에서 줄을 바꿔도 자연스럽다. */
const breaksAnywhere = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}]/u

export function wrap(text: string, size: number, width: number, maxLines: number): string[] {
  const lines = ['']
  // 띄어쓰기에서 먼저 나누고, 한 단어가 너무 길면 글자에서 나눈다.
  for (const word of text.split(/\s+/).flatMap((w) => (textWidth(w, size) > width ? graphemes(w).map((c, i) => (i ? `\0${c}` : c)) : [w]))) {
    const glue = word.startsWith('\0') || lines.at(-1) === '' ? '' : ' '
    const next = lines.at(-1)! + glue + word.replace('\0', '')
    if (textWidth(next, size) <= width || lines.at(-1) === '') lines[lines.length - 1] = next
    else lines.push(word.replace('\0', ''))
  }
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  let last = kept[maxLines - 1]!
  while (last && textWidth(`${last}…`, size) > width) last = graphemes(last).slice(0, -1).join('')
  kept[maxLines - 1] = `${last}…`
  return kept
}

const roundRect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`

const traced = (theme: Theme, d: string, seed: number, style: { stroke: string; width: number; dash?: number[] }, rough?: Look['rough']): Prim[] => {
  const paths = rough === undefined ? theme.stroke.trace(d, seed, 1, Boolean(style.dash)) : rough === 0 ? [d] : scribble(d, seed, rough === 1 ? 1 : 2.4, Boolean(style.dash))
  return paths.map((path) => ({ kind: 'path', d: path, ...style }))
}

/** 꼭짓점을 차례로 이은 닫힌 도형. 모서리를 r만큼 둥글린다. */
function polygon(points: Pt[], r: number) {
  const corner = (i: number) => {
    const [p, c, n] = [points.at(i - 1)!, points[i]!, points[(i + 1) % points.length]!]
    const toward = (q: Pt) => {
      const length = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1
      const k = Math.min(r, length / 2) / length
      return `${c[0] + (q[0] - c[0]) * k} ${c[1] + (q[1] - c[1]) * k}`
    }
    return r ? `${toward(p)}Q${c[0]} ${c[1]} ${toward(n)}` : `${c[0]} ${c[1]}`
  }
  return `M${points.map((_, i) => corner(i)).join('L')}Z`
}

function outlineOf(node: Node, theme: Theme) {
  const { w, h } = sizeOf(node)
  if (node.shape === 'ellipse') return `M0 ${h / 2}A${w / 2} ${h / 2} 0 0 1 ${w} ${h / 2}A${w / 2} ${h / 2} 0 0 1 0 ${h / 2}Z`
  const sharp = node.corners === 'sharp'
  const radius = sharp ? 0 : cornerOf({ w, h }, theme.stroke.radius)
  if (node.shape === 'diamond') return polygon([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]], radius)
  return sharp ? `M0 0H${w}V${h}H0Z` : roundRect(0, 0, w, h, radius)
}

const strokeOf = (item: Look & { emphasis?: boolean }, theme: Theme) => (item.stroke ? (strokes[item.stroke] ?? item.stroke) : item.emphasis ? theme.color.accent : theme.color.ink)
const dashOf = ({ line, dashed }: Look & { dashed?: boolean }, width: number) =>
  line === 'dotted' ? [0.5, width * 2 + 3] : line === 'dashed' || (dashed && !line) ? [6, 5] : undefined
const widthOf = (item: Look, theme: Theme) => theme.stroke.width * [1, 2, 3.5][(item.weight ?? 1) - 1]!
/** 어두운 배경 위의 글자는 밝게 쓴다. */
export const isDark = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return r! * 0.299 + g! * 0.587 + b! * 0.114 < 130
}

function nodePrims(node: Node, theme: Theme): Prim[] {
  const { color, font } = theme
  const { w, h } = sizeOf(node)
  const outline = outlineOf(node, theme)
  const fill = node.fill === 'none' ? undefined : node.fill ? (fills[node.fill] ?? node.fill) : color.surface
  const width = widthOf(node, theme) * (node.emphasis ? 1.8 : 1)
  const dash = dashOf(node, width)
  const body: Prim[] = [
    ...(fill ? [{ kind: 'path', d: outline, fill } as Prim] : []),
    ...traced(theme, outline, seedOf(node.id), { stroke: strokeOf(node, theme), width, ...(dash && { dash }) }, node.rough),
  ]
  // 둥글거나 뾰족한 도형은 글자를 놓을 수 있는 폭이 좁다.
  const usable = node.shape === 'ellipse' ? 0.75 : node.shape === 'diamond' ? 0.55 : 1
  const [ink, muted] = fill && isDark(fill) ? ['#ffffff', '#ffffffcc'] : [color.ink, color.muted]
  const iconSize = 28
  const gap = 10
  const room = Math.max(24, w * usable - 24 - (node.icon ? iconSize + gap : 0))
  const fit = room / font.advance
  let size = 14 * font.scale
  // 사람이 키운 도형에서는 높이가 허락하는 만큼 줄을 늘린다.
  const rows = (at: number) => (node.h ? Math.floor((h * usable - 12) / (at * 1.3)) : 0)
  // 넘칠 때는 박스를 키우지 않고 글자를 줄인다. 박스가 커지면 배치가 흔들린다.
  const broken = () => node.label.split(/\s+/).some((w) => !breaksAnywhere.test(w) && textWidth(w, size) > fit)
  const tall = () => wrap(node.label, size, fit, 9).length > Math.max(2, rows(size) - (node.note ? 1 : 0))
  while ((tall() && size > 12 * font.scale) || (broken() && size > 10.5 * font.scale)) size -= 0.5
  const two = wrap(node.label, size, fit, 3).length > 1
  const small = Math.min(size, (two ? 10.5 : 11.5) * font.scale)
  const title = wrap(node.label, size, fit, Math.max(node.note ? 2 : 3, rows(size) - (node.note ? 1 : 0))).map((text) => ({ text, size, weight: font.weight, color: ink }))
  const note = node.note ? wrap(node.note, small, fit, 2).map((text) => ({ text, size: small, weight: 400, color: muted })) : []
  const lines = [...title, ...note]
  const textW = Math.min(room, Math.max(...lines.map((l) => textWidth(l.text, l.size))) * font.advance)
  const left = (w - textW - (node.icon ? iconSize + gap : 0)) / 2
  let y = (h - lines.reduce((sum, l) => sum + l.size * 1.3, 0)) / 2
  return [
    ...body,
    ...(node.icon ? [{ kind: 'icon', x: left, y: (h - iconSize) / 2, size: iconSize, icon: node.icon } as Prim] : []),
    ...lines.map((line): Prim => {
      y += line.size * 1.3
      return { kind: 'text', ...line, x: node.icon ? left + iconSize + gap : w / 2, y: y - line.size * 0.65, align: node.icon ? 'start' : 'middle' }
    }),
  ]
}

const roundedPolyline = (points: Pt[], radius: number) => {
  let d = `M${points[0]![0]} ${points[0]![1]}`
  for (let i = 1; i < points.length - 1; i++) {
    const [p, c, n] = [points[i - 1]!, points[i]!, points[i + 1]!]
    const before = Math.hypot(c[0] - p[0], c[1] - p[1])
    const after = Math.hypot(n[0] - c[0], n[1] - c[1])
    const r = Math.min(radius, before / 2, after / 2)
    const from = [c[0] + ((p[0] - c[0]) / before) * r, c[1] + ((p[1] - c[1]) / before) * r]
    const to = [c[0] + ((n[0] - c[0]) / after) * r, c[1] + ((n[1] - c[1]) / after) * r]
    d += `L${from[0]} ${from[1]}Q${c[0]} ${c[1]} ${to[0]} ${to[1]}`
  }
  return `${d}L${points.at(-1)![0]} ${points.at(-1)![1]}`
}

type Segment = readonly [Pt, Pt]
const segmentsOf = (points: Pt[]): Segment[] => points.slice(1).map((p, i) => [points[i]!, p])

interface Label extends Box {
  lines: string[]
}
const LABEL_SIZE = 12
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

/** 이름을 선 위에 덮지 않고 선 옆에 둔다. 노드, 다른 이름, 다른 선을 가리지 않는 자리를 고른다. */
function placeLabel(text: string, points: Pt[], lines: Grid<Box>, solid: Grid<Box>, theme: Theme): Label {
  const size = LABEL_SIZE * theme.font.scale
  const shapes = [170, 84].map((width) => {
    const wrapped = wrap(text, size, width / theme.font.advance, 3)
    return { lines: wrapped, w: Math.max(...wrapped.map((l) => textWidth(l, size))) * theme.font.advance + 6, h: wrapped.length * size * 1.25 }
  })
  let best: Label | undefined
  let bestCost = Infinity
  for (const [a, b] of segmentsOf(points)) {
    const flat = a[1] === b[1]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (const shape of shapes) {
      for (const t of [0.5, 0.35, 0.65, 0.2, 0.8]) {
        for (const side of [-1, 1]) {
          const x = a[0] + (b[0] - a[0]) * t + (flat ? 0 : -side * (shape.w / 2 + 5)) - shape.w / 2
          const y = a[1] + (b[1] - a[1]) * t + (flat ? side * (shape.h / 2 + 3) : 0) - shape.h / 2
          const box = { x, y, w: shape.w, h: shape.h }
          let cost = Math.max(0, (flat ? shape.w : shape.h) - length) * 4 + Math.abs(t - 0.5) * 60 + shape.lines.length * 12 + (side > 0 ? 4 : 0) - Math.min(length, 200) * 0.2
          const hit = (penalty: number) => (other: Box) => {
            if (overlap(box, other)) cost += penalty
            return cost >= bestCost
          }
          solid.near(x, y, x + box.w, y + box.h, hit(2000))
          if (cost < bestCost) lines.near(x, y, x + box.w, y + box.h, hit(500))
          if (cost < bestCost - 1e-6) [best, bestCost] = [{ ...box, lines: shape.lines }, cost]
        }
      }
    }
  }
  return best!
}

function edgeShape(edge: Edge, points: Pt[], label: Label | undefined, theme: Theme): Shape {
  const { color, stroke, font } = theme
  const ink = strokeOf(edge, theme)
  const width = widthOf(edge, theme) * (edge.emphasis ? 1.6 : 1)
  const dash = dashOf(edge, width)
  // 굵은 선에서는 화살촉도 함께 커져야 방향이 보인다.
  const head = Math.max(1, Math.sqrt(width / stroke.width / (edge.emphasis ? 1.6 : 1)))
  const [tx, ty] = points.at(-1)!
  const [px, py] = points.at(-2)!
  const len = Math.hypot(tx - px, ty - py) || 1
  const [ux, uy] = [(tx - px) / len, (ty - py) / len]
  const wing = (side: number) => `${tx - ux * 9 * head + uy * 5 * head * side} ${ty - uy * 9 * head - ux * 5 * head * side}`
  const prims: Prim[] = [
    ...traced(theme, roundedPolyline(points, stroke.radius), seedOf(edge.id), { stroke: ink, width, ...(dash && { dash }) }, edge.rough),
    { kind: 'path', d: `M${wing(1)}L${tx} ${ty}L${wing(-1)}`, stroke: ink, width },
  ]
  if (label) {
    const size = LABEL_SIZE * font.scale
    prims.push({ kind: 'path', d: `M${label.x} ${label.y}h${label.w}v${label.h}h${-label.w}Z`, fill: color.paper })
    label.lines.forEach((text, i) =>
      prims.push({ kind: 'text', text, x: label.x + label.w / 2, y: label.y + (i + 0.5) * size * 1.25, size, weight: 500, color: edge.emphasis ? color.accent : color.muted, align: 'middle' }),
    )
  }
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const pad = 8
  const [x, y] = [Math.min(...xs, label?.x ?? Infinity) - pad, Math.min(...ys, label?.y ?? Infinity) - pad]
  const [right, bottom] = [Math.max(...xs, label ? label.x + label.w : -Infinity) + pad, Math.max(...ys, label ? label.y + label.h : -Infinity) + pad]
  return { id: edge.id, kind: 'edge', x: 0, y: 0, prims, bounds: { x, y, w: right - x, h: bottom - y }, ...(edge.opacity !== undefined && { opacity: edge.opacity / 100 }) }
}

const ZONE_PAD = 28
const ZONE_HEAD = 30

function zoneShapes(doc: Doc, theme: Theme): Shape[] {
  const template = templateOf(doc.meta.template)
  const columns = template.flow === 'columns' || doc.meta.down === true
  const zoned = Object.values(doc.nodes).filter((n) => n.zone)
  const reach = (n: Node) => {
    const b = boxOf(n)
    return (columns ? [b.x - ZONE_PAD, b.x + b.w + ZONE_PAD] : [b.y - ZONE_PAD, b.y + b.h + ZONE_PAD]) as [number, number]
  }
  // 사람이 다른 영역 쪽으로 옮긴 노드까지 감싸면 영역끼리 겹치므로 테두리 계산에서 뺀다.
  const strays = (n: Node) => {
    const [from, to] = reach(n)
    return zoned.some((o) => !o.pinned && o.zone !== n.zone && reach(o)[0] < to && reach(o)[1] > from)
  }
  const members = zoned.filter((n) => !n.pinned || !strays(n))
  if (template.flow === 'free' || members.length === 0) return []
  const span = (nodes: Node[]) => {
    const b = nodes.map(boxOf)
    return {
      x0: Math.min(...b.map((n) => n.x)) - ZONE_PAD,
      x1: Math.max(...b.map((n) => n.x + n.w)) + ZONE_PAD,
      y0: Math.min(...b.map((n) => n.y)) - ZONE_PAD,
      y1: Math.max(...b.map((n) => n.y + n.h)) + ZONE_PAD,
    }
  }
  const all = span(members)
  return template.zones.flatMap((zone): Shape[] => {
    const own = members.filter((n) => n.zone === zone.id)
    if (own.length === 0) return []
    const s = span(own)
    const x = columns ? s.x0 : all.x0
    const y = (columns ? all.y0 : s.y0) - ZONE_HEAD / 2
    const w = (columns ? s.x1 : all.x1) - x
    const h = (columns ? all.y1 : s.y1) - y
    return [
      {
        id: `zone:${zone.id}`,
        kind: 'zone',
        x,
        y,
        bounds: { x, y, w, h },
        prims: [
          ...traced(theme, roundRect(0, 0, w, h, theme.stroke.radius * 1.5), seedOf(zone.id), { stroke: theme.color.line, width: 1 }),
          { kind: 'text', x: 14, y: 17, text: zone.title[doc.meta.lang], size: 12 * theme.font.scale, weight: 600, color: theme.color.muted, align: 'start' },
        ],
      },
    ]
  })
}

function groupShapes(doc: Doc, theme: Theme): Shape[] {
  return [...groupBoxes(doc)].map(([id, box]): Shape => {
    const group = doc.groups[id]!
    const size = 12.5 * theme.font.scale
    const left = group.icon ? 40 : 14
    const [title] = wrap(group.label, size, (box.w - left - 14) / theme.font.advance, 1)
    return {
      id,
      kind: 'group',
      x: box.x,
      y: box.y,
      bounds: box,
      prims: [
        { kind: 'path', d: roundRect(0, 0, box.w, box.h, theme.stroke.radius * 1.5), fill: theme.color.paper },
        ...traced(theme, roundRect(0, 0, box.w, box.h, theme.stroke.radius * 1.5), seedOf(id), { stroke: theme.color.muted, width: 1 }),
        ...(group.icon ? [{ kind: 'icon', x: 14, y: 11, size: 18, icon: group.icon } as Prim] : []),
        { kind: 'text', x: left, y: 20, text: title!, size, weight: 600, color: theme.color.muted, align: 'start' },
      ],
    }
  })
}

const nodeCache = new WeakMap<Theme, WeakMap<Node, Prim[]>>()
const edgeCache = new WeakMap<Theme, WeakMap<Edge, { key: string; shape: Shape }>>()
const cacheFor = <K extends object, V>(root: WeakMap<Theme, WeakMap<K, V>>, theme: Theme) => {
  let cache = root.get(theme)
  if (!cache) root.set(theme, (cache = new WeakMap()))
  return cache
}

export function buildScene(doc: Doc): Scene {
  const theme = themeOf(doc.meta.theme)
  const nodes = cacheFor(nodeCache, theme)
  const edges = cacheFor(edgeCache, theme)
  const routes = routeEdges(doc)
  const shapes: Shape[] = [...zoneShapes(doc, theme), ...groupShapes(doc, theme)]
  const lines = new Grid<Box>()
  // 이름표가 피해야 할 것: 노드와 먼저 놓인 이름표
  const solid = new Grid<Box>()
  const put = (grid: Grid<Box>, box: Box) => grid.add(box.x, box.y, box.x + box.w, box.y + box.h, box)
  for (const points of routes.values()) {
    for (const [p, q] of segmentsOf(points)) put(lines, { x: Math.min(p[0], q[0]) - 1, y: Math.min(p[1], q[1]) - 1, w: Math.abs(p[0] - q[0]) + 2, h: Math.abs(p[1] - q[1]) + 2 })
  }
  for (const n of Object.values(doc.nodes)) put(solid, boxOf(n))
  for (const [id, points] of routes) {
    const edge = doc.edges[id]!
    const label = edge.label ? placeLabel(edge.label, points, lines, solid, theme) : undefined
    if (label) put(solid, label)
    const key = `${points.join()}|${label?.x},${label?.y},${label?.w}`
    let hit = edges.get(edge)
    if (hit?.key !== key) edges.set(edge, (hit = { key, shape: edgeShape(edge, points, label, theme) }))
    shapes.push(hit!.shape)
  }
  for (const node of stacked(doc)) {
    let prims = nodes.get(node)
    if (!prims) nodes.set(node, (prims = nodePrims(node, theme)))
    const { w, h } = sizeOf(node)
    shapes.push({
      id: node.id,
      kind: 'node',
      x: node.x,
      y: node.y,
      prims,
      bounds: boxOf(node),
      ...(node.opacity !== undefined && { opacity: node.opacity / 100 }),
      ...(node.angle && { turned: { angle: node.angle, cx: node.x + w / 2, cy: node.y + h / 2 } }),
    })
  }
  return { theme, shapes, bounds: unionOf(shapes) }
}

function unionOf(shapes: Shape[]): Box {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const { bounds: b } of shapes) {
    x0 = Math.min(x0, b.x)
    y0 = Math.min(y0, b.y)
    x1 = Math.max(x1, b.x + b.w)
    y1 = Math.max(y1, b.y + b.h)
  }
  return shapes.length ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 0, h: 0 }
}
