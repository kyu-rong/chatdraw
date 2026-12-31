import { around, groupBoxes, outlineBoxes, zoneBoxes } from '../geometry/boxes.ts'
import { ICON_GAP, fitText } from '../geometry/fit.ts'
import { CAPTION, TITLE_SIZE, boxOf, cornerOf, sizeOf, titleOf, type Box, type Pt } from '../geometry/geometry.ts'
import { lifelines } from '../geometry/messages.ts'
import { TABLE, columnOf, tableOf } from '../geometry/table.ts'
import { breaksAnywhere, TEXT_PAD, textOf, textWidth, wrap } from '../geometry/text.ts'
import { areaOf } from '../geometry/venn.ts'
import { isPicture, stacked, type Doc, type Edge, type Group, type Look, type Node } from '../model/model.ts'
import { sectionOfGroup, templateIn, zoneAt } from '../model/sections.ts'
import { isDark, mix, paletteOf, scribble, shadeOf, themeOf, type Theme } from '../model/themes.ts'
import { LABEL_SIZE, labelsOf, type Label } from '../routing/labels.ts'
import { routeEdges } from '../routing/router.ts'
import { contentsOf, isCard, visible } from './folding.ts'

/** Text a person can edit in place. Other text (the summary on a folded card) is generated. */
export type Part = 'name' | 'note' | 'columns'

/** The only vocabulary a renderer knows. Canvas or SVG, it only has to draw these three. */
export type Prim =
  | { kind: 'path'; d: string; stroke?: string; fill?: string; width?: number; dash?: number[] }
  | { kind: 'text'; x: number; y: number; text: string; size: number; weight: number; color: string; align: 'start' | 'middle'; part?: Part }
  /** ink: paint a purely black logo with this color. */
  | { kind: 'icon'; x: number; y: number; size: number; icon: string; ink?: string }

/** Coordinates in prims are relative to (x, y), so moving a node does not rebuild its prims. */
export interface Shape {
  id: string
  /** area is a shaded part of a Venn diagram, or the line running down in a sequence. It cannot be selected or moved on its own. */
  kind: 'zone' | 'group' | 'outline' | 'edge' | 'node' | 'area'
  x: number
  y: number
  bounds: Box
  prims: Prim[]
  /** The points an arrow passes through. The first and last touch the shapes. */
  points?: Pt[]
  /** 0 to 1, or 1 if missing. */
  opacity?: number
  /** Rotated around (cx, cy), in the same coordinates as x and y. */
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

/** A closed shape through the given vertices, with corners rounded by r. */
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
  // Arrows attach to the rounded vertices of a diamond in every theme, so a diamond is drawn sharp only when a person asks for it.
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
/** Color of text on a shape. On a color painted by a person it follows that color, not the theme. */
const wordsOn = ({ color }: Theme, own?: string) => (!own || (!isDark(own) && !isDark(color.paper)) ? [color.ink, color.muted] : isDark(own) ? ['#ffffff', '#ffffffcc'] : ['#1c1c1c', '#555555'])
/** Gives icons on a dark background the color that replaces a black logo. */
const iconOn = (back: string, ink: string, at: { x: number; y: number; size: number; icon: string }): Prim => ({ kind: 'icon', ...at, ...(isDark(back) && { ink }) })

/** The name and columns of a table. The name comes first in each line, so that editing can find where the line is. */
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
    // Font sizes make up for differences in text width, so text takes the same space in every theme.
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
  const marked = node.emphasis && !node.fill && !node.set
  const fill = marked ? color.accent : node.fill === 'none' ? undefined : node.fill ? (paletteOf(theme).fills[node.fill] ?? node.fill) : color.surface
  // Circles of a Venn diagram must be see-through, so that overlaps get darker by themselves.
  const tint = !node.set || !fill ? fill : node.fill ? `${fill}99` : `${color.ink}0d`
  const width = widthOf(node, theme) * (node.emphasis ? 1.8 : 1)
  const dash = dashOf(node, width)
  const body: Prim[] = [
    ...(tint ? [{ kind: 'path', d: outline, fill: tint } as Prim] : []),
    ...traced(theme, outline, seedOf(node.id), { stroke: strokeOf(node, theme), width, ...(dash && { dash }) }, node.rough),
  ]
  const [ink, muted] = wordsOn(theme, (marked || node.fill) && fill) as [string, string]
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
  const { room, title, note, size, small, icon } = fitText(node, w, font)
  const lines = [
    ...title.map((text) => ({ text, size, weight: font.weight, color: ink, part: 'name' as const })),
    ...note.map((text) => ({ text, size: small, weight: 400, color: muted, part: 'note' as const })),
  ]
  const textW = Math.min(room, Math.max(...lines.map((l) => textWidth(l.text, l.size))) * font.advance)
  const picture = isPicture(node)
  const beside = node.icon && !picture
  const left = (w - textW - (beside ? icon + ICON_GAP : 0)) / 2
  const words = lines.reduce((sum, l) => sum + l.size * 1.3, 0)
  let y = picture ? h - CAPTION + (CAPTION - words) / 2 : (h - words) / 2
  const side = Math.max(8, Math.min(w - 16, h - CAPTION - 8))
  return [
    ...body,
    // The outlines of people are black, so a dark box gets a light panel behind them.
    ...(picture && isDark(back) ? [{ kind: 'path', d: roundRect(8, 8, w - 16, Math.max(8, h - CAPTION - 8), 6), fill: '#ffffff' } as Prim] : []),
    ...(picture ? [{ kind: 'icon', x: (w - side) / 2, y: 8, size: side, icon: node.icon! } as Prim] : []),
    ...(beside ? [iconOn(back, ink, { x: left, y: (h - icon) / 2, size: icon, icon: node.icon! })] : []),
    ...lines.map((line): Prim => {
      y += line.size * 1.3
      return { kind: 'text', ...line, x: beside ? left + icon + ICON_GAP : w / 2, y: y - line.size * 0.65, align: beside ? 'start' : 'middle' }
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
  // Arrowheads have to grow with thick lines for the direction to stay visible.
  const head = Math.max(1, Math.sqrt(width / stroke.width / (edge.emphasis ? 1.6 : 1)))
  const headAt = ([tx, ty]: Pt, [px, py]: Pt): Prim => {
    const len = Math.hypot(tx - px, ty - py) || 1
    const [ux, uy] = [(tx - px) / len, (ty - py) / len]
    const wing = (side: number) => `${tx - ux * 9 * head + uy * 5 * head * side} ${ty - uy * 9 * head - ux * 5 * head * side}`
    return { kind: 'path', d: `M${wing(1)}L${tx} ${ty}L${wing(-1)}`, stroke: ink, width }
  }
  /** Draws a short bar on the side of one, and a crow's foot on the side of many. */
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
 * Groups and zones are drawn as areas only. With a border, they would look like the arrows running beside them.
 * Listed from back to front.
 */
interface Frame {
  id: string
  box: Box
  fill: string
  /** The color actually seen, with opacity mixed in */
  shown: string
  depth: number
}
const frameAt = (frames: Frame[], x: number, y: number) => frames.findLast(({ box: b }) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)

type Back = Box & { fill: string }
/**
 * A label sits on a background that hides the line. To keep the background unnoticed even when the label crosses the edge of an area, the areas underneath are painted again exactly where the label is.
 * Each lower layer is inset by one more pixel. At equal sizes, the color below would show at the edges.
 * ponytail: rounded corners of areas are treated as square. A label right on a corner is off by a few pixels.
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
  // A section shows only its title. The backgrounds of zones and groups are already inside.
  for (const [id, box] of groupBoxes(doc)) {
    const { template, fill } = doc.groups[id]!
    if (!isCard(doc, id) && !template && fill !== 'none') add(id, box, fill && (paletteOf(theme).fills[fill] ?? fill))
  }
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
    // A border is drawn only when a person styled the line or removed the background.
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

/** A folded group. The name is as large as fits, to be readable from afar, with what is inside written below. */
function cardPrims(doc: Doc, group: Group, { w, h }: Box, theme: Theme): Prim[] {
  const { color, font, stroke } = theme
  const size = Math.min(24, Math.max(14, Math.min(w / 12, h / 5))) * font.scale
  const small = Math.max(12 * font.scale, size * 0.55)
  const room = (w - 40) / font.advance
  const { count, names } = contentsOf(doc, group.id)
  const title = wrap(group.label, size, room, 2)
  const icon = group.icon ? size * 1.4 : 0
  const left = Math.max(0, Math.floor((h - 32 - icon - title.length * size * 1.3) / (small * 1.4)))
  const about = `${{ en: `${count} items`, ko: `${count}개`, zh: `${count} 项` }[doc.meta.lang]} · ${names.join(doc.meta.lang === 'zh' ? '、' : ', ')}`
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
    // In a Venn diagram, the title of the group is the title of the figure.
    const figure = Boolean(group.template) || templateIn(doc, sectionOfGroup(doc, id)).flow === 'sets'
    const size = (figure ? 16 : group.emphasis ? 14.5 : 12.5) * theme.font.scale
    const small = 13 * theme.font.scale
    const left = (group.icon ? 40 : 14) + (group.template ? 10 : 0)
    const [ink, muted] = wordsOn(theme, group.fill && fill) as [string, string]
    const outline = roundRect(0, 0, box.w, box.h, theme.stroke.radius * 1.5)
    const dash = dashOf(group, 1.4)
    const [title] = wrap(group.label, size, (box.w - left - 14) / theme.font.advance, 1)
    return {
      id,
      kind: 'group',
      x: box.x,
      y: box.y,
      bounds: box,
      prims: [
        ...(fill ? [{ kind: 'path', d: outline, fill } as Prim] : []),
        // Without a background, a thin border still shows what is inside. A border is paler than the arrows, so that it does not look like one of them.
        ...(group.emphasis || group.line || group.stroke || group.fill === 'none'
          ? traced(theme, outline, seedOf(id), {
              ...(group.emphasis
                ? { stroke: strokeOf(group, theme), width: theme.stroke.width * 1.8 }
                : group.stroke
                  ? { stroke: strokeOf(group, theme), width: 1.4 }
                  : { stroke: group.line ? mix(theme.color.paper, theme.color.muted, 0.6) : theme.color.muted, width: group.line ? 1.4 : 1 }),
              ...(dash && { dash }),
            })
          : []),
        ...(group.icon ? [iconOn(fill ?? theme.color.paper, theme.color.ink, { x: 14, y: 11, size: 18, icon: group.icon })] : []),
        { kind: 'text', x: left, y: figure ? 24 : 20, text: title!, size, weight: 600, color: figure || group.emphasis ? ink : muted, align: 'start', part: 'name' },
        ...(group.note
          ? [
              {
                kind: 'text',
                x: left,
                y: figure ? 46 : 39,
                text: wrap(group.note, small, (box.w - left - 14) / theme.font.advance, 1)[0]!,
                size: small,
                weight: 400,
                color: muted,
                align: 'start',
                part: 'note',
              } as Prim,
            ]
          : []),
      ],
    }
  })
}

const TAG_H = 18

/** Outlines around boxes of different groups. The name is a tag on the bottom border, because the titles of the groups are at the top. */
function outlineShapes(doc: Doc, theme: Theme, frames: Frame[]): Shape[] {
  return [...outlineBoxes(doc)].map(([id, boxes]): Shape => {
    const group = doc.groups[id]!
    const { x, y, w, h } = around(boxes)
    const color = strokeOf(group, theme)
    const width = group.emphasis ? theme.stroke.width * 1.8 : 1.4
    const dash = dashOf(group, width)
    const members = group
      .around!.flatMap((n) => doc.nodes[n] ?? [])
      .map(boxOf)
      .sort((a, b) => a.x - b.x)
    const [size, small] = [12.5 * theme.font.scale, 12 * theme.font.scale]
    const wide = (text: string, at: number) => textWidth(text, at) * theme.font.advance
    const tagOf = (box: Box, i: number): Prim[] => {
      const room = Math.max(box.w - 24, 180) - (group.icon ? 20 : 0)
      const title = wrap(group.label, size, (room - (group.note ? 60 : 0)) / theme.font.advance, 1)[0]!
      const left = room - wide(title, size) - 8
      // A note that is still empty needs a place to type it.
      const note = group.note && (wrap(group.note, small, left / theme.font.advance, 1)[0] || ' ')
      const long = wide(title, size) + (note ? wide(note, small) + 8 : 0) + (group.icon ? 20 : 0) + 16
      // Between two boxes, where no arrow leaves downward.
      const [a, b] = boxes.length > 1 ? [] : members.slice(Math.floor((members.length - 1) / 2))
      const middle = a && b && b.x > a.x + a.w ? (a.x + a.w + b.x) / 2 : box.x + box.w / 2
      const at = { x: Math.round(middle - long / 2) - x, y: box.y + box.h - TAG_H / 2 - y }
      const back = frameAt(frames, middle, box.y + box.h)?.shown ?? theme.color.paper
      const [ink, muted] = wordsOn(theme, back) as [string, string]
      const line = { kind: 'text', y: at.y + TAG_H / 2 } as const
      const name = { ...line, text: title, size, weight: 600, color: group.stroke || group.emphasis ? color : ink, ...(i === 0 && { part: 'name' as const }) }
      const text = at.x + 8 + (group.icon ? 20 : 0)
      return [
        { kind: 'path', d: roundRect(at.x, at.y, long, TAG_H, Math.min(TAG_H / 2, theme.stroke.radius)), fill: back },
        ...(group.icon ? [iconOn(back, theme.color.ink, { x: at.x + 7, y: at.y + 2, size: 14, icon: group.icon })] : []),
        // The width is a generous estimate, so a name alone goes in the middle of it.
        group.icon || note ? { ...name, x: text, align: 'start' } : { ...name, x: at.x + long / 2, align: 'middle' },
        ...(note ? [{ ...line, x: text + wide(title, size) + 8, text: note, size: small, weight: 400, color: muted, align: 'start' as const, ...(i === 0 && { part: 'note' as const }) }] : []),
      ]
    }
    return {
      id,
      kind: 'outline',
      x,
      y,
      bounds: { x, y, w, h: h + TAG_H / 2 },
      prims: boxes.flatMap((b, i) => [
        ...traced(theme, roundRect(b.x - x, b.y - y, b.w, b.h, theme.stroke.radius * 1.5), seedOf(id) + i, { stroke: color, width, ...(dash && { dash }) }),
        ...tagOf(b, i),
      ]),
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

/** Shades the areas of a Venn diagram that hold emphasized items. */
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

/** Narrow fonts have no Chinese or Japanese characters, and the font shown instead is wider. So that text is drawn smaller to fit the same space. */
const fitted = (prims: Prim[], { font }: Theme) => (font.advance < 1 ? prims.map((p) => (p.kind === 'text' && breaksAnywhere.test(p.text) ? { ...p, size: p.size * font.advance } : p)) : prims)

export function buildScene(whole: Doc): Scene {
  const doc = visible(whole)
  const theme = themeOf(doc.meta.theme)
  const nodes = cacheFor(nodeCache, theme)
  const edges = cacheFor(edgeCache, theme)
  const routes = routeEdges(doc)
  const frames = framesOf(doc, theme)
  const groups = groupShapes(doc, theme, frames)
  const isSection = (s: Shape) => Boolean(doc.groups[s.id]!.template)
  const shapes: Shape[] = [
    ...groups.filter(isSection),
    ...zoneShapes(doc, theme, frames),
    ...groups.filter((s) => !isSection(s)),
    ...outlineShapes(doc, theme, frames),
    ...lifelineShapes(doc, theme),
  ].map((s) => ({
    ...s,
    prims: fitted(s.prims, theme),
  }))
  const labels = labelsOf(doc, routes, theme)
  for (const [id, points] of routes) {
    const edge = doc.edges[id]!
    const label = labels.get(id)
    const backs = label ? backsOf(frames, label, theme.color.paper) : []
    const key = `${points.join()}|${label?.x},${label?.y},${label?.w}|${backs.map((b) => Object.values(b).join()).join('|')}`
    let hit = edges.get(edge)
    if (hit?.key !== key) {
      const shape = edgeShape(edge, points, label, backs, theme)
      edges.set(edge, (hit = { key, shape: { ...shape, prims: fitted(shape.prims, theme) } }))
    }
    shapes.push(hit!.shape)
  }
  for (const node of stacked(doc)) {
    if (isCard(doc, node.id)) {
      const box = boxOf(node)
      shapes.push({ id: node.id, kind: 'group', x: box.x, y: box.y, bounds: box, prims: fitted(cardPrims(whole, doc.groups[node.id]!, box, theme), theme) })
      continue
    }
    let prims = nodes.get(node)
    if (!prims) nodes.set(node, (prims = fitted(nodePrims(node, theme), theme)))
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

/** Only the picked shapes and groups with what is inside, exactly where they are. Arrows stay when both ends do. */
export function pickedScene(whole: Doc, chosen: ReadonlySet<string>): Scene {
  const doc = visible(whole)
  // Dragging over an area picks the shapes only, so a group comes along when everything in it is picked. One shape alone stays alone.
  const [full, partial] = [new Set<string>(), new Set<string>()]
  for (const { id, group } of Object.values(doc.nodes)) {
    let has = chosen.has(id)
    for (let g = group; g; g = doc.groups[g]?.parent) {
      has ||= chosen.has(g)
      const side = has ? full : partial
      side.add(g)
    }
  }
  const picked = chosen.size > 1 ? new Set([...chosen, ...[...full].filter((g) => !partial.has(g))]) : chosen
  const inside = (group: string | undefined) => {
    for (let g = group; g; g = doc.groups[g]?.parent) if (picked.has(g)) return true
    return false
  }
  const kept = (id: string) => picked.has(id) || inside(doc.nodes[id]?.group ?? doc.groups[id]?.parent)
  const { theme, shapes: all } = buildScene(whole)
  const shapes = all.filter(({ id, kind }) => {
    if (kind === 'edge') return picked.has(id) || (kept(doc.edges[id]!.from) && kept(doc.edges[id]!.to))
    const of = id.slice(id.indexOf(':') + 1)
    if (kind === 'outline') return picked.has(id) || doc.groups[id]!.around!.every(kept)
    if (kind === 'zone') return picked.has(id) || inside(zoneAt(of).section)
    // The id of an area names the shapes it belongs to.
    return kind === 'area' ? of.split(',').every(kept) : kept(id)
  })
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
