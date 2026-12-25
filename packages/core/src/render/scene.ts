import { groupBoxes, zoneBoxes } from '../geometry/boxes.ts'
import { ICON, ICON_GAP, fitText } from '../geometry/fit.ts'
import { TITLE_SIZE, boxOf, cornerOf, sizeOf, titleOf, type Box, type Pt } from '../geometry/geometry.ts'
import { lifelines } from '../geometry/messages.ts'
import { TABLE, columnOf, tableOf } from '../geometry/table.ts'
import { TEXT_PAD, textOf, textWidth, wrap } from '../geometry/text.ts'
import { areaOf } from '../geometry/venn.ts'
import { stacked, type Doc, type Edge, type Group, type Look, type Node } from '../model/model.ts'
import { sectionOfGroup, templateIn, zoneAt } from '../model/sections.ts'
import { isDark, mix, paletteOf, scribble, shadeOf, themeOf, type Theme } from '../model/themes.ts'
import { LABEL_SIZE, labelsOf, type Label } from '../routing/labels.ts'
import { routeEdges } from '../routing/router.ts'
import { contentsOf, isCard, visible } from './folding.ts'

/** 사람이 그 자리에서 고칠 수 있는 글자. 그 밖의 글자(접은 카드의 요약)는 저절로 만들어진다. */
export type Part = 'name' | 'note' | 'columns'

/** 렌더러가 아는 유일한 어휘. Canvas든 SVG든 이 세 가지만 그릴 줄 알면 된다. */
export type Prim =
  | { kind: 'path'; d: string; stroke?: string; fill?: string; width?: number; dash?: number[] }
  | { kind: 'text'; x: number; y: number; text: string; size: number; weight: number; color: string; align: 'start' | 'middle'; part?: Part }
  /** ink: 검은색뿐인 로고를 이 색으로 칠한다. */
  | { kind: 'icon'; x: number; y: number; size: number; icon: string; ink?: string }

/** prims의 좌표는 (x, y)를 원점으로 한다. 그래서 노드를 옮겨도 prims를 다시 만들지 않는다. */
export interface Shape {
  id: string
  /** area는 벤 다이어그램에서 색칠한 부분과 시퀀스에서 아래로 내려오는 선이다. 따로 고르거나 옮길 수 없다. */
  kind: 'zone' | 'group' | 'edge' | 'node' | 'area'
  x: number
  y: number
  bounds: Box
  prims: Prim[]
  /** 연결선이 지나는 점. 처음과 끝은 도형에 닿는다. */
  points?: Pt[]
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
  if (node.shape === 'pill') {
    const r = Math.min(w, h) / 2
    return `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`
  }
  // 선은 테마와 상관없이 마름모의 둥근 꼭짓점에 붙는다. 그래서 마름모는 사람이 정했을 때만 각지게 그린다.
  const sharp = node.corners ? node.corners === 'sharp' : !theme.stroke.radius && node.shape !== 'diamond'
  const radius = sharp ? 0 : cornerOf({ w, h }, theme.stroke.radius || 8)
  if (node.shape === 'diamond')
    return polygon(
      [
        [w / 2, 0],
        [w, h / 2],
        [w / 2, h],
        [0, h / 2],
      ],
      radius,
    )
  return sharp ? `M0 0H${w}V${h}H0Z` : roundRect(0, 0, w, h, radius)
}

const strokeOf = (item: Look & { emphasis?: boolean }, theme: Theme) => (item.stroke ? (paletteOf(theme).strokes[item.stroke] ?? item.stroke) : item.emphasis ? theme.color.accent : theme.color.ink)
const dashOf = ({ line, dashed }: Look & { dashed?: boolean }, width: number) => (line === 'dotted' ? [0.5, width * 2 + 3] : line === 'dashed' || (dashed && !line) ? [6, 5] : undefined)
const widthOf = (item: Look, theme: Theme) => theme.stroke.width * [1, 2, 3.5][(item.weight ?? 1) - 1]!
/** 도형 위에 쓰는 글자색. 사람이 칠한 색 위에서는 테마가 아니라 그 색에 맞춘다. */
const wordsOn = ({ color }: Theme, own?: string) => (!own || (!isDark(own) && !isDark(color.paper)) ? [color.ink, color.muted] : isDark(own) ? ['#ffffff', '#ffffffcc'] : ['#1c1c1c', '#555555'])
/** 어두운 바탕에 놓는 아이콘에는 검은 로고를 대신 칠할 색을 붙인다. */
const iconOn = (back: string, ink: string, at: { x: number; y: number; size: number; icon: string }): Prim => ({ kind: 'icon', ...at, ...(isDark(back) && { ink }) })

/** 테이블의 이름과 컬럼. 줄마다 이름을 먼저 두어, 고칠 때 그 줄의 자리를 알 수 있게 한다. */
function tablePrims(node: Node, theme: Theme, ink: string, muted: string, back: string): Prim[] {
  const { font } = theme
  const { w, type, key } = tableOf(node)
  const text = (value: string, x: number, y: number, size: number, right: number, style: { weight: number; color: string; part: Part }): Prim => ({
    kind: 'text',
    text: wrap(value, size * font.scale, (right - x) / font.advance + 1, 1)[0] ?? '',
    x,
    y,
    size: size * font.scale,
    align: 'start',
    ...style,
  })
  const left = TABLE.pad + (node.icon ? TABLE.icon + 8 : 0)
  const after = left + textWidth(node.label, TABLE.title * font.scale) * font.advance * 1.06 + TABLE.gap / 2
  const right = w - TABLE.pad
  return [
    ...(node.icon ? [iconOn(back, ink, { x: TABLE.pad, y: (TABLE.head - TABLE.icon) / 2, size: TABLE.icon, icon: node.icon })] : []),
    text(node.label, left, TABLE.head / 2, TABLE.title, right, { weight: font.weight, color: ink, part: 'name' }),
    ...(node.note && after < right ? [text(node.note, after, TABLE.head / 2, TABLE.note, right, { weight: 400, color: muted, part: 'note' })] : []),
    ...traced(theme, `M0 ${TABLE.head}H${w}`, seedOf(`${node.id}:head`), { stroke: strokeOf(node, theme), width: theme.stroke.width }, node.rough),
    ...node.columns!.flatMap((line, i): Prim[] => {
      const column = columnOf(line)
      const y = TABLE.head + 3 + (i + 0.5) * TABLE.row
      const main = column.keys.includes('PK')
      return [
        text(column.name, TABLE.pad, y, TABLE.text, right, { weight: main ? 700 : 500, color: ink, part: 'columns' }),
        ...(column.type ? [text(column.type, type, y, TABLE.text, right, { weight: 400, color: muted, part: 'columns' })] : []),
        ...(column.keys ? [text(column.keys, key, y, TABLE.key, right, { weight: 600, color: main ? ink : muted, part: 'columns' })] : []),
      ]
    }),
  ]
}

function nodePrims(node: Node, theme: Theme): Prim[] {
  const { color, font } = theme
  if (node.shape === 'text') {
    const { size, lines, w } = textOf(node)
    // 글꼴마다 다른 글자 폭을 크기로 맞춰, 테마를 바꿔도 차지하는 자리가 같다.
    return lines.map((text, i) => ({
      kind: 'text',
      text,
      x: node.in ? w / 2 : TEXT_PAD,
      y: TEXT_PAD + (i + 0.5) * size * 1.3,
      size: size / font.advance,
      weight: node.in && node.emphasis ? 700 : 500,
      color: strokeOf(node.in ? { ...node, emphasis: false } : node, theme),
      align: node.in ? 'middle' : 'start',
      part: 'name',
    }))
  }
  const { w, h } = sizeOf(node)
  const outline = outlineOf(node, theme)
  const fill = node.fill === 'none' ? undefined : node.fill ? (paletteOf(theme).fills[node.fill] ?? node.fill) : color.surface
  // 벤 다이어그램의 원은 비쳐 보여야 겹친 곳이 저절로 진해진다.
  const tint = !node.set || !fill ? fill : node.fill ? `${fill}99` : `${color.ink}0d`
  const width = widthOf(node, theme) * (node.emphasis ? 1.8 : 1)
  const dash = dashOf(node, width)
  const body: Prim[] = [
    ...(tint ? [{ kind: 'path', d: outline, fill: tint } as Prim] : []),
    ...traced(theme, outline, seedOf(node.id), { stroke: strokeOf(node, theme), width, ...(dash && { dash }) }, node.rough),
  ]
  const [ink, muted] = wordsOn(theme, node.fill && fill) as [string, string]
  const back = fill ?? color.paper
  if (node.set) {
    const { lines, y } = titleOf(node)
    return [
      ...body,
      ...lines.map((text, i): Prim => ({
        kind: 'text',
        text,
        x: w / 2,
        y: y - node.y + (i + 0.5) * TITLE_SIZE * 1.3,
        size: TITLE_SIZE / font.advance,
        weight: font.weight,
        color: ink,
        align: 'middle',
        part: 'name',
      })),
    ]
  }
  if (node.columns) return [...body, ...tablePrims(node, theme, ink, muted, back)]
  const { room, title, note, size, small } = fitText(node, w, font)
  const lines = [
    ...title.map((text) => ({ text, size, weight: font.weight, color: ink, part: 'name' as const })),
    ...note.map((text) => ({ text, size: small, weight: 400, color: muted, part: 'note' as const })),
  ]
  const textW = Math.min(room, Math.max(...lines.map((l) => textWidth(l.text, l.size))) * font.advance)
  const left = (w - textW - (node.icon ? ICON + ICON_GAP : 0)) / 2
  let y = (h - lines.reduce((sum, l) => sum + l.size * 1.3, 0)) / 2
  return [
    ...body,
    ...(node.icon ? [iconOn(back, ink, { x: left, y: (h - ICON) / 2, size: ICON, icon: node.icon })] : []),
    ...lines.map((line): Prim => {
      y += line.size * 1.3
      return { kind: 'text', ...line, x: node.icon ? left + ICON + ICON_GAP : w / 2, y: y - line.size * 0.65, align: node.icon ? 'start' : 'middle' }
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

function edgeShape(edge: Edge, points: Pt[], label: Label | undefined, backs: Back[], theme: Theme): Shape {
  const { color, stroke, font } = theme
  const ink = strokeOf(edge, theme)
  const width = widthOf(edge, theme) * (edge.emphasis ? 1.6 : 1)
  const dash = dashOf(edge, width)
  // 굵은 선에서는 화살촉도 함께 커져야 방향이 보인다.
  const head = Math.max(1, Math.sqrt(width / stroke.width / (edge.emphasis ? 1.6 : 1)))
  const headAt = ([tx, ty]: Pt, [px, py]: Pt): Prim => {
    const len = Math.hypot(tx - px, ty - py) || 1
    const [ux, uy] = [(tx - px) / len, (ty - py) / len]
    const wing = (side: number) => `${tx - ux * 9 * head + uy * 5 * head * side} ${ty - uy * 9 * head - ux * 5 * head * side}`
    return { kind: 'path', d: `M${wing(1)}L${tx} ${ty}L${wing(-1)}`, stroke: ink, width }
  }
  /** 하나인 쪽은 짧은 막대, 여럿인 쪽은 세 갈래로 그린다. */
  const endAt = ([tx, ty]: Pt, [px, py]: Pt, many: boolean): Prim => {
    const len = Math.hypot(tx - px, ty - py) || 1
    const [ux, uy] = [(tx - px) / len, (ty - py) / len]
    const at = (back: number, side: number) => `${tx - ux * back * head + uy * side * head} ${ty - uy * back * head - ux * side * head}`
    return { kind: 'path', d: many ? `M${at(0, 7)}L${at(12, 0)}L${at(0, -7)}` : `M${at(9, 6)}L${at(9, -6)}`, stroke: ink, width }
  }
  const prims: Prim[] = [
    ...traced(theme, roundedPolyline(points, stroke.radius), seedOf(edge.id), { stroke: ink, width, ...(dash && { dash }) }, edge.rough),
    ...(edge.relation
      ? [endAt(points[0]!, points[1]!, edge.relation === 'N:M'), endAt(points.at(-1)!, points.at(-2)!, edge.relation !== '1:1')]
      : [...(edge.heads === 'none' ? [] : [headAt(points.at(-1)!, points.at(-2)!)]), ...(edge.heads === 'both' ? [headAt(points[0]!, points[1]!)] : [])]),
  ]
  if (label) {
    const size = LABEL_SIZE * font.scale
    for (const { x, y, w, h, fill } of backs) prims.push({ kind: 'path', d: `M${x} ${y}h${w}v${h}h${-w}Z`, fill })
    label.lines.forEach((text, i) =>
      prims.push({
        kind: 'text',
        text,
        x: label.x + label.w / 2,
        y: label.y + (i + 0.5) * size * 1.25,
        size,
        weight: 500,
        color: edge.emphasis ? color.accent : color.muted,
        align: 'middle',
        part: 'name',
      }),
    )
  }
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const pad = 8
  const [x, y] = [Math.min(...xs, label?.x ?? Infinity) - pad, Math.min(...ys, label?.y ?? Infinity) - pad]
  const [right, bottom] = [Math.max(...xs, label ? label.x + label.w : -Infinity) + pad, Math.max(...ys, label ? label.y + label.h : -Infinity) + pad]
  return {
    id: edge.id,
    kind: 'edge',
    x: 0,
    y: 0,
    prims,
    points,
    bounds: { x, y, w: right - x, h: bottom - y },
    ...(edge.opacity !== undefined && { opacity: edge.opacity / 100 }),
  }
}

/**
 * 그룹과 영역은 면으로만 그린다. 테두리를 그으면 나란히 가는 연결선과 구분되지 않는다.
 * 뒤에 있는 것부터 늘어놓는다.
 */
interface Frame {
  id: string
  box: Box
  fill: string
  /** 투명도까지 섞어 실제로 보이는 색 */
  shown: string
  depth: number
}
const frameAt = (frames: Frame[], x: number, y: number) => frames.findLast(({ box: b }) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)

type Back = Box & { fill: string }
/**
 * 이름은 선을 가리는 바탕 위에 쓴다. 이름이 면의 가장자리에 걸쳐도 바탕이 눈에 띄지 않도록, 깔린 면을 이름의 자리만큼 똑같이 다시 칠한다.
 * 아래에 까는 것일수록 안쪽으로 1씩 줄인다. 크기가 같으면 가장자리에 아래 색이 비친다.
 * ponytail: 면의 둥근 모서리는 네모로 본다. 이름이 모서리에 딱 걸리면 몇 픽셀이 다르다.
 */
function backsOf(frames: Frame[], label: Label, paper: string): Back[] {
  const under = frames.filter(({ box: b }) => b.x < label.x + label.w && b.x + b.w > label.x && b.y < label.y + label.h && b.y + b.h > label.y)
  return [{ box: label, shown: paper }, ...under].flatMap(({ box, shown }, i): Back[] => {
    const inset = under.length - i
    const [x, y] = [Math.max(label.x + inset, box.x), Math.max(label.y + inset, box.y)]
    const [w, h] = [Math.min(label.x + label.w - inset, box.x + box.w) - x, Math.min(label.y + label.h - inset, box.y + box.h) - y]
    return w > 0 && h > 0 ? [{ x, y, w, h, fill: shown }] : []
  })
}

function framesOf(doc: Doc, theme: Theme): Frame[] {
  const frames: Frame[] = []
  const add = (id: string, box: Box, own?: string, opacity = 100) => {
    const under = frameAt(frames, box.x + box.w / 2, box.y + box.h / 2)
    const depth = (under?.depth ?? 0) + 1
    const fill = own ?? shadeOf(theme, depth)
    frames.push({ id, box, depth, fill, shown: opacity === 100 ? fill : mix(under?.shown ?? theme.color.paper, fill, opacity / 100) })
  }
  for (const [id, box] of zoneBoxes(doc)) {
    const fill = doc.zones[id]?.fill
    if (fill !== 'none') add(`zone:${id}`, box, fill && (paletteOf(theme).fills[fill] ?? fill), doc.zones[id]?.opacity)
  }
  // 구역은 제목만 보인다. 안에 이미 영역과 그룹의 바탕이 있다.
  for (const [id, box] of groupBoxes(doc)) if (!isCard(doc, id) && !doc.groups[id]!.template) add(id, box)
  return frames
}

function zoneShapes(doc: Doc, theme: Theme, frames: Frame[]): Shape[] {
  return [...zoneBoxes(doc)].map(([id, box]): Shape => {
    const at = zoneAt(id)
    const { zones } = templateIn(doc, at.section)
    const zone = doc.zones[id]
    const { x, y, w, h } = box
    const outline = zone?.corners === 'sharp' ? `M0 0H${w}V${h}H0Z` : roundRect(0, 0, w, h, Math.min(w / 2, h / 2, theme.stroke.radius * 1.5))
    const width = zone?.weight ? widthOf(zone, theme) : 1
    const dash = zone && dashOf(zone, width)
    const fill = frames.find((f) => f.id === `zone:${id}`)?.fill
    // 사람이 선을 꾸몄거나 바탕을 없앴을 때만 테두리를 긋는다.
    const lined = zone && (zone.stroke || zone.weight || zone.line || zone.rough || !fill)
    const size = 12 * theme.font.scale
    const [title] = wrap(zone?.title ?? zones.find((z) => z.id === at.zone)!.title[doc.meta.lang], size, Math.max(24, w - 28) / theme.font.advance, 1)
    return {
      id: `zone:${id}`,
      kind: 'zone',
      x,
      y,
      bounds: box,
      prims: [
        ...(fill ? [{ kind: 'path', d: outline, fill } as Prim] : []),
        ...(lined ? traced(theme, outline, seedOf(id), { stroke: zone.stroke ? strokeOf(zone, theme) : theme.color.muted, width, ...(dash && { dash }) }, zone.rough) : []),
        {
          kind: 'text',
          x: 14,
          y: 17,
          text: title!,
          size,
          weight: 600,
          color: !zone?.fill || !fill ? theme.color.muted : isDark(fill) ? '#ffffff' : wordsOn(theme, fill)[1]!,
          align: 'start',
          part: 'name',
        },
      ],
      ...(zone?.opacity !== undefined && { opacity: zone.opacity / 100 }),
    }
  })
}

/** 접은 그룹. 멀리서도 읽히게 이름을 자리에 맞춰 크게 쓰고, 그 아래에 무엇이 들었는지 적는다. */
function cardPrims(doc: Doc, group: Group, { w, h }: Box, theme: Theme): Prim[] {
  const { color, font, stroke } = theme
  const size = Math.min(24, Math.max(14, Math.min(w / 12, h / 5))) * font.scale
  const small = Math.max(12 * font.scale, size * 0.55)
  const room = (w - 40) / font.advance
  const { count, names } = contentsOf(doc, group.id)
  const title = wrap(group.label, size, room, 2)
  const icon = group.icon ? size * 1.4 : 0
  const left = Math.max(0, Math.floor((h - 32 - icon - title.length * size * 1.3) / (small * 1.4)))
  const about = `${doc.meta.lang === 'ko' ? `${count}개` : `${count} items`} · ${names.join(', ')}`
  const lines = left ? wrap(about, small, room, Math.min(3, left)) : []
  const outline = roundRect(0, 0, w, h, stroke.radius * 1.5)
  let y = (h - icon - title.length * size * 1.3 - lines.length * small * 1.4) / 2
  const prims: Prim[] = [
    { kind: 'path', d: outline, fill: color.surface },
    ...traced(theme, outline, seedOf(group.id), { stroke: color.ink, width: stroke.width }),
    ...(group.icon ? [iconOn(color.surface, color.ink, { x: (w - size) / 2, y, size, icon: group.icon })] : []),
  ]
  y += icon
  for (const [text, big] of [...title.map((l) => [l, true] as const), ...lines.map((l) => [l, false] as const)]) {
    const line = big ? size * 1.3 : small * 1.4
    prims.push({
      kind: 'text',
      text,
      x: w / 2,
      y: y + line / 2,
      size: big ? size : small,
      weight: big ? font.weight : 400,
      color: big ? color.ink : color.muted,
      align: 'middle',
      ...(big && { part: 'name' }),
    })
    y += line
  }
  return prims
}

function groupShapes(doc: Doc, theme: Theme, frames: Frame[]): Shape[] {
  const open = [...groupBoxes(doc)].filter(([id]) => !isCard(doc, id))
  return open.map(([id, box]): Shape => {
    const group = doc.groups[id]!
    const fill = frames.find((f) => f.id === id)?.fill
    // 벤 다이어그램에서는 그룹의 제목이 곧 그림의 제목이다.
    const figure = Boolean(group.template) || templateIn(doc, sectionOfGroup(doc, id)).flow === 'sets'
    const size = (figure ? 16 : 12.5) * theme.font.scale
    const small = 13 * theme.font.scale
    const left = (group.icon ? 40 : 14) + (group.template ? 10 : 0)
    const [title] = wrap(group.label, size, (box.w - left - 14) / theme.font.advance, 1)
    return {
      id,
      kind: 'group',
      x: box.x,
      y: box.y,
      bounds: box,
      prims: [
        ...(fill ? [{ kind: 'path', d: roundRect(0, 0, box.w, box.h, theme.stroke.radius * 1.5), fill } as Prim] : []),
        ...(group.icon ? [iconOn(fill ?? theme.color.paper, theme.color.ink, { x: 14, y: 11, size: 18, icon: group.icon })] : []),
        { kind: 'text', x: left, y: figure ? 24 : 20, text: title!, size, weight: 600, color: figure ? theme.color.ink : theme.color.muted, align: 'start', part: 'name' },
        ...(group.note
          ? [
              {
                kind: 'text',
                x: left,
                y: 46,
                text: wrap(group.note, small, (box.w - left - 14) / theme.font.advance, 1)[0]!,
                size: small,
                weight: 400,
                color: theme.color.muted,
                align: 'start',
                part: 'note',
              } as Prim,
            ]
          : []),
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

const lifelineShapes = (doc: Doc, theme: Theme): Shape[] =>
  lifelines(doc).map(({ id, x, y, h }) => ({
    id: `life:${id}`,
    kind: 'area',
    x,
    y,
    bounds: { x: x - 1, y, w: 2, h },
    prims: traced(theme, `M0 0V${h}`, seedOf(id), { stroke: theme.color.muted, width: 1, dash: [4, 5] }),
  }))

/** 벤 다이어그램에서 강조한 항목이 있는 부분을 색칠한다. */
function areaShapes(doc: Doc, theme: Theme): Shape[] {
  const circles = Object.values(doc.nodes).filter((n) => n.set)
  const marked = Object.values(doc.nodes).filter((n) => n.in?.length && n.emphasis)
  return [
    ...Map.groupBy(marked, (n) =>
      circles
        .filter((c) => n.in!.includes(c.id))
        .map((c) => c.id)
        .join(),
    ),
  ].flatMap(([key]): Shape[] => {
    const ids = key.split(',')
    const own = circles.filter((c) => c.group === doc.nodes[ids[0]!]?.group)
    const loops = key ? areaOf(own, ids) : []
    if (!loops.length) return []
    const [xs, ys] = [loops.flat().map((p) => p[0]), loops.flat().map((p) => p[1])]
    const [x, y] = [Math.min(...xs), Math.min(...ys)]
    const d = loops.map((loop) => `M${loop.map((p) => `${(p[0] - x).toFixed(1)} ${(p[1] - y).toFixed(1)}`).join('L')}Z`).join('')
    return [{ id: `area:${key}`, kind: 'area', x, y, bounds: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }, prims: [{ kind: 'path', d, fill: `${theme.color.accent}40` }] }]
  })
}

export function buildScene(whole: Doc): Scene {
  const doc = visible(whole)
  const theme = themeOf(doc.meta.theme)
  const nodes = cacheFor(nodeCache, theme)
  const edges = cacheFor(edgeCache, theme)
  const routes = routeEdges(doc)
  const frames = framesOf(doc, theme)
  const groups = groupShapes(doc, theme, frames)
  const isSection = (s: Shape) => Boolean(doc.groups[s.id]!.template)
  const shapes: Shape[] = [...groups.filter(isSection), ...zoneShapes(doc, theme, frames), ...groups.filter((s) => !isSection(s)), ...lifelineShapes(doc, theme)]
  const labels = labelsOf(doc, routes, theme)
  for (const [id, points] of routes) {
    const edge = doc.edges[id]!
    const label = labels.get(id)
    const backs = label ? backsOf(frames, label, theme.color.paper) : []
    const key = `${points.join()}|${label?.x},${label?.y},${label?.w}|${backs.map((b) => Object.values(b).join()).join('|')}`
    let hit = edges.get(edge)
    if (hit?.key !== key) edges.set(edge, (hit = { key, shape: edgeShape(edge, points, label, backs, theme) }))
    shapes.push(hit!.shape)
  }
  for (const node of stacked(doc)) {
    if (isCard(doc, node.id)) {
      const box = boxOf(node)
      shapes.push({ id: node.id, kind: 'group', x: box.x, y: box.y, bounds: box, prims: cardPrims(whole, doc.groups[node.id]!, box, theme) })
      continue
    }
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
  const top = shapes.findLastIndex((s) => s.kind === 'node' && doc.nodes[s.id]!.set)
  if (top >= 0) shapes.splice(top + 1, 0, ...areaShapes(doc, theme))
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
