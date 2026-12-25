import { groupBoxes, zoneBoxes } from '../geometry/boxes.ts'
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
  /** 가리거나 가려진 것의 수. 상자와 다른 이름은 선보다 무겁게 센다. */
  hidden: number
}
export const LABEL_SIZE = 12
/** Labels longer than this take more than one line. */
const WRAP = 170
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

/** Width of a label on one line in the widest theme, up to where labels wrap anyway. */
export const labelWidth = (text: string) => Math.min(WRAP, textWidth(text, LABEL_SIZE * widest.font.scale) * widest.font.advance) + 6

export const fitsOnOneLine = (text: string) => labelWidth(text) < WRAP + 6

const shapeOf = (text: string, width: number, { font }: Theme) => {
  const size = LABEL_SIZE * font.scale
  // Never cut a word to fit a narrow gap.
  const word = Math.max(...text.split(/\s+/).map((w) => (breaksAnywhere.test(w) ? 0 : textWidth(w, size))))
  const lines = balance(text, size, Math.max(width / font.advance, Math.min(word, WRAP / font.advance)), 3)
  return { lines, w: Math.max(...lines.map((l) => textWidth(l, size))) * font.advance + 6, h: lines.length * size * 1.25 }
}

/** 이름을 선 위에 덮지 않고 선 옆에 둔다. 노드, 다른 이름, 다른 선을 가리지 않는 자리를 고른다. */
function placeLabel(text: string, points: Pt[], lines: Grid<Box>, solid: Grid<Box>, borders: Grid<Box>, theme: Theme): Label {
  const shapes = [WRAP, 84, 56].map((width) => shapeOf(text, width, theme))
  let best: Omit<Label, 'hidden'> | undefined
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
          // 이름의 바탕이 테두리를 끊지 않게 한다. 다른 자리가 마땅치 않으면 그대로 둔다.
          if (cost < bestCost) borders.near(x, y, x + box.w, y + box.h, hit(40))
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
  return { ...best!, hidden }
}

/** 모든 연결선 이름의 자리. 먼저 놓은 이름은 나중 이름이 피한다. */
export function labelsOf(doc: Doc, routes: Map<string, Pt[]>, theme: Theme): Map<string, Label> {
  const lines = new Grid<Box>()
  // 이름표가 피해야 할 것: 노드와 먼저 놓인 이름표
  const solid = new Grid<Box>()
  const put = (grid: Grid<Box>, box: Box) => grid.add(box.x, box.y, box.x + box.w, box.y + box.h, box)
  const thin = ([p, q]: Segment): Box => ({ x: Math.min(p[0], q[0]) - 1, y: Math.min(p[1], q[1]) - 1, w: Math.abs(p[0] - q[0]) + 2, h: Math.abs(p[1] - q[1]) + 2 })
  for (const points of routes.values()) for (const line of segmentsOf(points)) put(lines, thin(line))
  const borders = new Grid<Box>()
  for (const { x, y, w, h } of [...groupBoxes(doc).values(), ...zoneBoxes(doc).values()]) {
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
  const labels = new Map<string, Label>()
  const messages = drawnMessages(doc)
  for (const [id, { label }] of messages) if (label) (labels.set(id, label), put(solid, label))
  // 사람이 옮긴 이름은 그 자리에 두고, 나머지가 피한다.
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
