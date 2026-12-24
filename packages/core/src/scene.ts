import { NODE_H, NODE_W, type Doc, type Edge, type Node } from './model.ts'
import { routeEdges, type Pt } from './router.ts'
import { templateOf } from './templates.ts'
import { themeOf, type Theme } from './themes.ts'

/** 렌더러가 아는 유일한 어휘. Canvas든 SVG든 이 세 가지만 그릴 줄 알면 된다. */
export type Prim =
  | { kind: 'path'; d: string; stroke?: string; fill?: string; width?: number; dash?: number[] }
  | { kind: 'text'; x: number; y: number; text: string; size: number; weight: number; color: string; align: 'start' | 'middle' }
  | { kind: 'icon'; x: number; y: number; size: number; icon: string }

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** prims의 좌표는 (x, y)를 원점으로 한다. 그래서 노드를 옮겨도 prims를 다시 만들지 않는다. */
export interface Shape {
  id: string
  kind: 'zone' | 'edge' | 'node'
  x: number
  y: number
  bounds: Box
  prims: Prim[]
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

const traced = (theme: Theme, d: string, seed: number, style: { stroke: string; width: number; dash?: number[] }): Prim[] =>
  theme.stroke.trace(d, seed).map((path) => ({ kind: 'path', d: path, ...style }))

function nodePrims(node: Node, theme: Theme): Prim[] {
  const { color, stroke, font } = theme
  const outline = roundRect(0, 0, NODE_W, NODE_H, stroke.radius)
  const iconSize = 28
  const gap = 12
  const room = NODE_W - 28 - (node.icon ? iconSize + gap : 0)
  const fit = room / font.advance
  let size = 14 * font.scale
  // 넘칠 때는 박스를 키우지 않고 글자를 줄인다. 박스가 커지면 배치가 흔들린다.
  const tooTight = () => wrap(node.label, size, fit, 9).length > 2 || node.label.split(/\s+/).some((w) => !breaksAnywhere.test(w) && textWidth(w, size) > fit)
  while (tooTight() && size > 10.5 * font.scale) size -= 1
  const lines = wrap(node.label, size, fit, 3)
  const textW = Math.min(room, Math.max(...lines.map((l) => textWidth(l, size))) * font.advance)
  const left = (NODE_W - textW - (node.icon ? iconSize + gap : 0)) / 2
  const lineHeight = size * 1.25
  return [
    { kind: 'path', d: outline, fill: color.surface },
    ...traced(theme, outline, seedOf(node.id), { stroke: node.emphasis ? color.accent : color.ink, width: stroke.width * (node.emphasis ? 1.8 : 1) }),
    ...(node.icon ? [{ kind: 'icon', x: left, y: (NODE_H - iconSize) / 2, size: iconSize, icon: node.icon } as Prim] : []),
    ...lines.map(
      (text, i): Prim => ({
        kind: 'text',
        text,
        x: node.icon ? left + iconSize + gap : NODE_W / 2,
        y: NODE_H / 2 + (i - (lines.length - 1) / 2) * lineHeight,
        size,
        weight: font.weight,
        color: color.ink,
        align: node.icon ? 'start' : 'middle',
      }),
    ),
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

/** 이름을 놓을 구간과 위치를 고른다. 긴 구간을 선호하되 다른 선이나 노드를 가리는 곳은 피한다. */
function labelSpot(points: Pt[], others: Segment[], nodes: Node[]) {
  let best = { segment: segmentsOf(points)[0]!, x: 0, y: 0 }
  let bestCost = Infinity
  for (const segment of segmentsOf(points)) {
    const [a, b] = segment
    for (const t of [0.5, 0.35, 0.65]) {
      const [x, y] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      const covers = (x0: number, y0: number, x1: number, y1: number) => x0 < x + 26 && x1 > x - 26 && y0 < y + 12 && y1 > y - 12
      const hidden =
        others.filter(([p, q]) => covers(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]))).length +
        nodes.filter((n) => covers(n.x, n.y, n.x + NODE_W, n.y + NODE_H)).length
      const cost = hidden * 400 - Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.abs(t - 0.5) * 40
      if (cost < bestCost) [best, bestCost] = [{ segment, x, y }, cost]
    }
  }
  return best
}

function edgeShape(edge: Edge, points: Pt[], spot: ReturnType<typeof labelSpot> | undefined, theme: Theme): Shape {
  const { color, stroke, font } = theme
  const ink = edge.emphasis ? color.accent : color.ink
  const width = stroke.width * (edge.emphasis ? 1.6 : 1)
  const [tx, ty] = points.at(-1)!
  const [px, py] = points.at(-2)!
  const len = Math.hypot(tx - px, ty - py) || 1
  const [ux, uy] = [(tx - px) / len, (ty - py) / len]
  const wing = (side: number) => `${tx - ux * 9 + uy * 5 * side} ${ty - uy * 9 - ux * 5 * side}`
  const prims: Prim[] = [
    ...traced(theme, roundedPolyline(points, stroke.radius), seedOf(edge.id), { stroke: ink, width, ...(edge.dashed && { dash: [6, 5] }) }),
    { kind: 'path', d: `M${wing(1)}L${tx} ${ty}L${wing(-1)}`, stroke: ink, width },
  ]
  if (edge.label && spot) {
    const { segment: [a, b], x: mx, y: my } = spot
    const size = 11.5 * font.scale
    const room = a[1] === b[1] ? Math.max(48, Math.abs(b[0] - a[0]) - 28) : 104
    const lines = wrap(edge.label, size, room / font.advance, 2)
    const w = Math.max(...lines.map((l) => textWidth(l, size))) * font.advance + 10
    const h = lines.length * size * 1.25 + 4
    prims.push({ kind: 'path', d: `M${mx - w / 2} ${my - h / 2}h${w}v${h}h${-w}Z`, fill: color.paper })
    lines.forEach((text, i) =>
      prims.push({ kind: 'text', text, x: mx, y: my + (i - (lines.length - 1) / 2) * size * 1.25, size, weight: 500, color: edge.emphasis ? color.accent : color.muted, align: 'middle' }),
    )
  }
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const pad = 60
  const [x, y] = [Math.min(...xs) - pad, Math.min(...ys) - pad]
  return { id: edge.id, kind: 'edge', x: 0, y: 0, prims, bounds: { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y } }
}

const ZONE_PAD = 28
const ZONE_HEAD = 30

function zoneShapes(doc: Doc, theme: Theme): Shape[] {
  const template = templateOf(doc.meta.template)
  const columns = template.flow === 'columns'
  const zoned = Object.values(doc.nodes).filter((n) => n.zone)
  const reach = (n: Node) => (columns ? [n.x - ZONE_PAD, n.x + NODE_W + ZONE_PAD] : [n.y - ZONE_PAD, n.y + NODE_H + ZONE_PAD]) as [number, number]
  // 사람이 다른 영역 쪽으로 옮긴 노드까지 감싸면 영역끼리 겹치므로 테두리 계산에서 뺀다.
  const strays = (n: Node) => {
    const [from, to] = reach(n)
    return zoned.some((o) => !o.pinned && o.zone !== n.zone && reach(o)[0] < to && reach(o)[1] > from)
  }
  const members = zoned.filter((n) => !n.pinned || !strays(n))
  if (template.flow === 'free' || members.length === 0) return []
  const span = (nodes: Node[]) => ({
    x0: Math.min(...nodes.map((n) => n.x)) - ZONE_PAD,
    x1: Math.max(...nodes.map((n) => n.x)) + NODE_W + ZONE_PAD,
    y0: Math.min(...nodes.map((n) => n.y)) - ZONE_PAD,
    y1: Math.max(...nodes.map((n) => n.y)) + NODE_H + ZONE_PAD,
  })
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
  const shapes: Shape[] = zoneShapes(doc, theme)
  const all = Object.values(doc.nodes)
  for (const [id, points] of routes) {
    const edge = doc.edges[id]!
    const others = edge.label ? [...routes].flatMap(([other, p]) => (other === id ? [] : segmentsOf(p))) : []
    const spot = edge.label ? labelSpot(points, others, all) : undefined
    const key = `${points.join()}|${spot?.x},${spot?.y}`
    let hit = edges.get(edge)
    if (hit?.key !== key) edges.set(edge, (hit = { key, shape: edgeShape(edge, points, spot, theme) }))
    shapes.push(hit!.shape)
  }
  for (const node of Object.values(doc.nodes)) {
    let prims = nodes.get(node)
    if (!prims) nodes.set(node, (prims = nodePrims(node, theme)))
    shapes.push({ id: node.id, kind: 'node', x: node.x, y: node.y, prims, bounds: { x: node.x, y: node.y, w: NODE_W, h: NODE_H } })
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
