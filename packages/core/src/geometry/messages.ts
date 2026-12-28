import type { Doc, Edge, Node } from '../model/model.ts'
import { sectionOf, sectionsOf, slice, templateIn, type SectionKey } from '../model/sections.ts'
import { boxOf, type Box, type Pt } from './geometry.ts'
import { balance, textWidth } from './text.ts'

export const LOOP = { w: 32, h: 18 }
const SIZE = 12
/** The maximum width of a message label. Longer ones take two lines. */
const WIDEST = 220

/** One message. y is the height of its arrow. */
export interface Message {
  edge: Edge
  y: number
  lines: string[]
  w: number
  h: number
}

export const people = (part: Doc): Node[] => Object.values(part.nodes).filter((n) => n.shape !== 'text')
export const middle = (n: Node) => boxOf(n).x + boxOf(n).w / 2

/** Messages are placed in step order. step only means order, and inserting between two uses a value in the middle. */
export function messagesOf(part: Doc): Message[] {
  const all = people(part)
  const ids = new Set(all.map((n) => n.id))
  let y = Math.max(0, ...all.map((n) => boxOf(n).y + boxOf(n).h)) + 10
  if (all.length) y = Math.max(...all.map((n) => boxOf(n).y + boxOf(n).h)) + 10
  return Object.values(part.edges)
    .filter((e) => ids.has(e.from) && ids.has(e.to))
    .sort((a, b) => (a.step ?? 0) - (b.step ?? 0))
    .map((edge) => {
      const lines = edge.label ? balance(edge.label, SIZE, WIDEST, 2) : []
      const h = lines.length * SIZE * 1.3
      y += 24 + Math.max(16, h)
      const at = y
      if (edge.from === edge.to) y += LOOP.h
      // Leaves a little extra so that themes with wider text have enough room too.
      return { edge, y: at, lines, w: Math.max(0, ...lines.map((l) => textWidth(l, SIZE))) * 1.06 + 6, h }
    })
}

const pointsOf = (part: Doc, { edge, y }: Message): Pt[] => {
  const [a, b] = [middle(part.nodes[edge.from]!), middle(part.nodes[edge.to]!)]
  return edge.from === edge.to
    ? [
        [a, y],
        [a + LOOP.w, y],
        [a + LOOP.w, y + LOOP.h],
        [a, y + LOOP.h],
      ]
    : [
        [a, y],
        [b, y],
      ]
}
/** The label goes right above the arrow, or beside the loop for a message to itself. */
const labelOf = (part: Doc, m: Message): Box => {
  const [a, b] = [middle(part.nodes[m.edge.from]!), middle(part.nodes[m.edge.to]!)]
  return m.edge.from === m.edge.to ? { x: a + LOOP.w + 6, y: m.y + LOOP.h / 2 - m.h / 2, w: m.w, h: m.h } : { x: (a + b) / 2 - m.w / 2, y: m.y - m.h - 4, w: m.w, h: m.h }
}

const isSequence = (doc: Doc, key: SectionKey) => templateIn(doc, key).flow === 'sequence'
/** The sections drawn as sequences */
const sequencesIn = (doc: Doc): { part: Doc; messages: Message[] }[] =>
  [undefined, ...sectionsOf(doc).map((g) => g.id)]
    .filter((key) => isSequence(doc, key))
    .map((key) => slice(doc, key))
    .map((part) => ({ part, messages: messagesOf(part) }))

export interface Drawn {
  points: Pt[]
  label?: Box & { lines: string[]; hidden: number }
}
/** The lines and label positions of all messages. Unlike ordinary arrows, their order decides their position. */
export function drawnMessages(doc: Doc): Map<string, Drawn> {
  return new Map(
    sequencesIn(doc).flatMap(({ part, messages }) =>
      messages.map((m) => [m.edge.id, { points: pointsOf(part, m), ...(m.lines.length && { label: { ...labelOf(part, m), lines: m.lines, hidden: 0 } }) }] as const),
    ),
  )
}

const bottomOf = (part: Doc, messages: Message[]) => {
  const last = messages.at(-1)
  return last ? last.y + (last.edge.from === last.edge.to ? LOOP.h : 0) + 28 : Math.max(...people(part).map((n) => boxOf(n).y + boxOf(n).h)) + 48
}
/** The line that runs down from each participant */
export const lifelines = (doc: Doc): { id: string; x: number; y: number; h: number }[] =>
  sequencesIn(doc).flatMap(({ part, messages }) =>
    people(part).map((n) => {
      const { y, h } = boxOf(n)
      return { id: n.id, x: middle(n), y: y + h, h: Math.max(0, bottomOf(part, messages) - y - h) }
    }),
  )

/** What takes up space in a sequence besides boxes (messages, labels and the lines running down) */
export function sequenceBoxes(part: Doc): Box[] {
  if (!isSequence(part, undefined) || !people(part).length) return []
  const messages = messagesOf(part)
  const boxes = people(part).map(boxOf)
  const y = Math.min(...boxes.map((b) => b.y))
  return [{ x: boxes[0]!.x, y, w: boxes[0]!.w, h: bottomOf(part, messages) - y }, ...messages.map((m) => labelOf(part, m))]
}

/** The messages of the sequence the arrow belongs to, or undefined if it is not in a sequence. */
export function messagesWith(doc: Doc, { from, to }: Pick<Edge, 'from' | 'to'>): Message[] | undefined {
  const [a, b] = [doc.nodes[from], doc.nodes[to]]
  if (!a || !b) return undefined
  const key = sectionOf(doc, a)
  if (key !== sectionOf(doc, b) || !isSequence(doc, key) || a.shape === 'text' || b.shape === 'text') return undefined
  return messagesOf(slice(doc, key))
}
