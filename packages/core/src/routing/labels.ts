import { groupBoxes, outlineBoxes, titleBoxes, zoneBoxes } from '../geometry/boxes.ts'
import { boxOf, type Box, type Pt } from '../geometry/geometry.ts'
import { Grid } from '../geometry/grid.ts'
import { drawnMessages } from '../geometry/messages.ts'
import { balance, breaksAnywhere, textWidth } from '../geometry/text.ts'
import type { Doc } from '../model/model.ts'
import { pointAt } from './bends.ts'
import { widest, type Theme } from '../model/themes.ts'

type Segment = readonly [Pt, Pt]
const segmentsOf = (points: Pt[]): Segment[] => points.slice(1).map((p, i) => [points[i]!, p])

export interface Label extends Box {
  lines: string[]
  /** How much it covers or is covered by. Boxes and other labels weigh more than lines and borders. */
  hidden: number
}
export const LABEL_SIZE = 12
/** Labels longer than this take more than one line. */
const WRAP = 170
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

/** Width of a label on one line in the widest theme, up to where labels wrap anyway. */
export const labelWidth = (text: string) => Math.min(WRAP, textWidth(text, LABEL_SIZE * widest.font.scale) * widest.font.advance) + 6

export const fitsOnOneLine = (text: string) => labelWidth(text) < WRAP + 6

interface Shape {
  lines: string[]
  w: number
  h: number
}
const measure = (text: string, width: number, { font }: Theme): Shape => {
  const size = LABEL_SIZE * font.scale
  // Never cut a word to fit a narrow gap.
  const word = Math.max(...text.split(/\s+/).map((w) => (breaksAnywhere.test(w) ? 0 : textWidth(w, size))))
  const lines = balance(text, size, Math.max(width / font.advance, Math.min(word, WRAP / font.advance)), 3)
  return { lines, w: Math.max(...lines.map((l) => textWidth(l, size))) * font.advance + 6, h: lines.length * size * 1.25 }
}

/** Every label is placed again on each frame of a drag, so its shape is measured only once. */
const measured = new WeakMap<Theme, Map<string, Shape>>()
const shapeOf = (text: string, width: number, theme: Theme): Shape => {
  let known = measured.get(theme)
  // ponytail: starts over at 5000 entries. Drop the oldest ones if a diagram ever has that many labels.
  if (!known || known.size >= 5000) measured.set(theme, (known = new Map()))
  const key = `${width} ${text}`
  let shape = known.get(key)
  if (!shape) known.set(key, (shape = measure(text, width, theme)))
  return shape
}

/** Puts a label beside the line instead of on it, where it covers no node, label or other line. */
function placeLabel(text: string, points: Pt[], lines: Grid<Box>, solid: Grid<Box>, borders: Grid<Box>, theme: Theme): Label {
  const shapes = [WRAP, 84, 56].map((width) => shapeOf(text, width, theme))
  let best: Omit<Label, 'hidden'> | undefined
  let bestCost = Infinity
  for (const [a, b] of segmentsOf(points)) {
    const flat = a[1] === b[1]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (const shape of shapes) {
      // Right next to an end there may be just enough room between a shape and another line.
      const snug = flat ? (shape.w / 2 + 2) / length : 1
      for (const t of [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9, ...(snug < 0.5 ? [snug, 1 - snug] : [])]) {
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
          // The background of a label should not cut a border. If there is no better place, leave it.
          if (cost < bestCost) borders.near(x, y, x + box.w, y + box.h, hit(120))
          if (cost < bestCost - 1e-6) [best, bestCost] = [{ ...box, lines: shape.lines }, cost]
        }
      }
    }
  }
  const { x, y, w, h } = best!
  let hidden = 0
  const count = (weight: number) => (other: Box) => void (overlap(best!, other) && (hidden += weight))
  solid.near(x, y, x + w, y + h, count(3))
  lines.near(x, y, x + w, y + h, count(1))
  borders.near(x, y, x + w, y + h, count(2))
  return { ...best!, hidden }
}

/** Positions of all arrow labels. Later labels avoid the ones already placed. */
export function labelsOf(doc: Doc, routes: Map<string, Pt[]>, theme: Theme): Map<string, Label> {
  const lines = new Grid<Box>()
  // What labels must avoid: nodes, titles of groups, and labels already placed
  const solid = new Grid<Box>()
  const put = (grid: Grid<Box>, box: Box) => grid.add(box.x, box.y, box.x + box.w, box.y + box.h, box)
  const thin = ([p, q]: Segment): Box => ({ x: Math.min(p[0], q[0]) - 1, y: Math.min(p[1], q[1]) - 1, w: Math.abs(p[0] - q[0]) + 2, h: Math.abs(p[1] - q[1]) + 2 })
  for (const points of routes.values()) for (const line of segmentsOf(points)) put(lines, thin(line))
  const borders = new Grid<Box>()
  for (const { x, y, w, h } of [...groupBoxes(doc).values(), ...[...outlineBoxes(doc).values()].flat(), ...zoneBoxes(doc).values()]) {
    for (const line of segmentsOf([
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
      [x, y],
    ]))
      put(borders, thin(line))
  }
  for (const n of Object.values(doc.nodes)) put(solid, boxOf(n))
  for (const title of titleBoxes(doc)) put(solid, title)
  const labels = new Map<string, Label>()
  const messages = drawnMessages(doc)
  for (const [id, { label }] of messages) if (label) (labels.set(id, label), put(solid, label))
  // A label moved by a person stays where it is, and the rest avoid it.
  for (const [id, points] of routes) {
    const { label: text, labelAt } = doc.edges[id]!
    if (!text || !labelAt || messages.has(id)) continue
    const { lines, w, h } = shapeOf(text, WRAP, theme)
    const [x, y] = pointAt(points, labelAt.t)
    const label = { x: x + labelAt.dx - w / 2, y: y + labelAt.dy - h / 2, w, h, lines, hidden: 0 }
    labels.set(id, label)
    put(solid, label)
  }
  for (const [id, points] of routes) {
    const text = doc.edges[id]!.label
    if (!text || labels.has(id)) continue
    const label = placeLabel(text, points, lines, solid, borders, theme)
    labels.set(id, label)
    put(solid, label)
  }
  return labels
}
