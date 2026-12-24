import { widthFor, autoSized } from './fit.ts'
import { boxOf, sizeOf, type Box, type Pt } from './geometry.ts'
import type { Doc, Edge, Node } from './model.ts'
import { sectionOf, sectionsOf, slice, templateIn, type SectionKey } from './sections.ts'
import { textWidth, wrap } from './text.ts'

/** 참여자 사이의 가장 좁은 간격 */
const GAP = 48
const LOOP = { w: 32, h: 18 }
const SIZE = 12
/** 메시지 이름의 최대 폭. 넘으면 두 줄로 쓴다. */
const WIDEST = 220

/** 메시지 하나. y는 화살표의 높이이다. */
export interface Message {
  edge: Edge
  y: number
  lines: string[]
  w: number
  h: number
}

const people = (part: Doc): Node[] => Object.values(part.nodes).filter((n) => n.shape !== 'text')
const middle = (n: Node) => boxOf(n).x + boxOf(n).w / 2

/** 메시지는 step 순서로 놓인다. step은 순서만 뜻하고, 사이에 끼울 때는 중간 값을 쓴다. */
function messagesOf(part: Doc): Message[] {
  const all = people(part)
  const ids = new Set(all.map((n) => n.id))
  let y = Math.max(0, ...all.map((n) => boxOf(n).y + boxOf(n).h)) + 10
  if (all.length) y = Math.max(...all.map((n) => boxOf(n).y + boxOf(n).h)) + 10
  return Object.values(part.edges)
    .filter((e) => ids.has(e.from) && ids.has(e.to))
    .sort((a, b) => (a.step ?? 0) - (b.step ?? 0))
    .map((edge) => {
      const lines = edge.label ? wrap(edge.label, SIZE, WIDEST, 2) : []
      const h = lines.length * SIZE * 1.3
      y += 24 + Math.max(16, h)
      const at = y
      if (edge.from === edge.to) y += LOOP.h
      // 글자 폭이 넓은 테마에서도 모자라지 않게 조금 넉넉히 잡는다.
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
/** 이름은 화살표 바로 위에, 자신에게 보내는 메시지는 고리 옆에 쓴다. */
const labelOf = (part: Doc, m: Message): Box => {
  const [a, b] = [middle(part.nodes[m.edge.from]!), middle(part.nodes[m.edge.to]!)]
  return m.edge.from === m.edge.to ? { x: a + LOOP.w + 6, y: m.y + LOOP.h / 2 - m.h / 2, w: m.w, h: m.h } : { x: (a + b) / 2 - m.w / 2, y: m.y - m.h - 4, w: m.w, h: m.h }
}

const isSequence = (doc: Doc, key: SectionKey) => templateIn(doc, key).flow === 'sequence'
/** 시퀀스로 그린 구역들 */
const sequencesIn = (doc: Doc): { part: Doc; messages: Message[] }[] =>
  [undefined, ...sectionsOf(doc).map((g) => g.id)]
    .filter((key) => isSequence(doc, key))
    .map((key) => slice(doc, key))
    .map((part) => ({ part, messages: messagesOf(part) }))

export interface Drawn {
  points: Pt[]
  label?: Box & { lines: string[]; hidden: number }
}
/** 모든 메시지의 선과 이름의 자리. 일반 연결선과 달리 순서가 자리를 정한다. */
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
/** 참여자마다 아래로 내려오는 선 */
export const lifelines = (doc: Doc): { id: string; x: number; y: number; h: number }[] =>
  sequencesIn(doc).flatMap(({ part, messages }) =>
    people(part).map((n) => {
      const { y, h } = boxOf(n)
      return { id: n.id, x: middle(n), y: y + h, h: Math.max(0, bottomOf(part, messages) - y - h) }
    }),
  )

/** 시퀀스에서 상자 말고도 자리를 차지하는 것(메시지, 이름, 아래로 내려오는 선) */
export function sequenceBoxes(part: Doc): Box[] {
  if (!isSequence(part, undefined) || !people(part).length) return []
  const messages = messagesOf(part)
  const boxes = people(part).map(boxOf)
  const y = Math.min(...boxes.map((b) => b.y))
  return [{ x: boxes[0]!.x, y, w: boxes[0]!.w, h: bottomOf(part, messages) - y }, ...messages.map((m) => labelOf(part, m))]
}

/** 참여자를 적힌 순서대로 늘어놓고, 메시지의 이름이 들어가도록 사이를 벌린다. */
export function layoutSequence(part: Doc): Doc {
  const messages = messagesOf(part)
  const nodes = { ...part.nodes }
  const at = new Map<string, number>()
  let before: { mid: number; w: number } | undefined
  for (const n of people(part)) {
    const { w: _, ...bare } = n
    const w = autoSized(n) ? widthFor(bare) : sizeOf(n).w
    let mid = before ? before.mid + (before.w + w) / 2 + GAP : w / 2
    for (const m of messages) {
      const { from, to } = m.edge
      const other = from === n.id ? to : to === n.id ? from : undefined
      if (other !== undefined && at.has(other)) mid = Math.max(mid, at.get(other)! + m.w + 28)
      // 고리 옆의 이름이 다음 참여자의 선을 덮지 않게 한다.
      if (from === to && before && at.get(from) === before.mid) mid = Math.max(mid, before.mid + LOOP.w + 6 + m.w + 12)
    }
    mid = Math.round(mid)
    at.set(n.id, mid)
    before = { mid, w }
    nodes[n.id] = { ...bare, ...(w !== sizeOf(bare).w && { w }), ...(!autoSized(n) && n.w && { w: n.w }), x: mid - w / 2, y: 0 }
  }
  return { ...part, nodes }
}

/** 사람이 손댄 시퀀스에서는 새 참여자를 맨 오른쪽에 붙인다. */
export function joinSequence(part: Doc, targets: string[]): Doc {
  const nodes = { ...part.nodes }
  for (const id of targets) {
    const settled = Object.values(nodes).filter((n) => n.shape !== 'text' && (n.id === id ? false : !targets.includes(n.id) || targets.indexOf(n.id) < targets.indexOf(id)))
    const boxes = settled.map(boxOf)
    nodes[id] = { ...nodes[id]!, x: boxes.length ? Math.max(...boxes.map((b) => b.x + b.w)) + GAP : 0, y: boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0 }
  }
  return { ...part, nodes }
}

/** 그 화살표가 속한 시퀀스의 메시지들. 시퀀스의 화살표가 아니면 undefined이다. */
export function messagesWith(doc: Doc, { from, to }: Pick<Edge, 'from' | 'to'>): Message[] | undefined {
  const [a, b] = [doc.nodes[from]!, doc.nodes[to]!]
  const key = sectionOf(doc, a)
  if (key !== sectionOf(doc, b) || !isSequence(doc, key) || a.shape === 'text' || b.shape === 'text') return undefined
  return messagesOf(slice(doc, key))
}
