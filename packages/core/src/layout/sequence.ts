import { widthFor, autoSized } from '../geometry/fit.ts'
import { boxOf, sizeOf } from '../geometry/geometry.ts'
import { LOOP, messagesOf, people } from '../geometry/messages.ts'
import type { Doc } from '../model/model.ts'

/** 참여자 사이의 가장 좁은 간격 */
const GAP = 48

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
