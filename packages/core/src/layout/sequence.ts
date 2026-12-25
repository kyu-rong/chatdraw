import { widthFor, autoSized } from '../geometry/fit.ts'
import { boxOf, sizeOf } from '../geometry/geometry.ts'
import { LOOP, messagesOf, people } from '../geometry/messages.ts'
import type { Doc } from '../model/model.ts'

/** The smallest gap between participants */
const GAP = 48

/** Lines up the participants in the order written, spreading them so that message labels fit. */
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
      // The label beside a loop must not cover the next participant's line.
      if (from === to && before && at.get(from) === before.mid) mid = Math.max(mid, before.mid + LOOP.w + 6 + m.w + 12)
    }
    mid = Math.round(mid)
    at.set(n.id, mid)
    before = { mid, w }
    nodes[n.id] = { ...bare, ...(w !== sizeOf(bare).w && { w }), ...(!autoSized(n) && n.w && { w: n.w }), x: mid - w / 2, y: 0 }
  }
  return { ...part, nodes }
}

/** In a sequence touched by a person, a new participant goes at the far right. */
export function joinSequence(part: Doc, targets: string[]): Doc {
  const nodes = { ...part.nodes }
  for (const id of targets) {
    const settled = Object.values(nodes).filter((n) => n.shape !== 'text' && (n.id === id ? false : !targets.includes(n.id) || targets.indexOf(n.id) < targets.indexOf(id)))
    const boxes = settled.map(boxOf)
    nodes[id] = { ...nodes[id]!, x: boxes.length ? Math.max(...boxes.map((b) => b.x + b.w)) + GAP : 0, y: boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0 }
  }
  return { ...part, nodes }
}
