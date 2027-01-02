import type { Command, Doc, DrawStep } from '@chatdraw/core'

/** One line to show. The name of something removed is looked up in the diagram before the removal. */
export function stepOf(change: Command, before: Doc, after: Doc): DrawStep {
  const id = 'id' in change && change.id ? change.id : change.type === 'connect' ? `${change.from}-${change.to}` : ''
  const doc = after.nodes[id] || after.edges[id] || after.groups[id] ? after : before
  const edge = doc.edges[id]
  const nameOf = (id: string) => (doc.nodes[id] ?? doc.groups[id])?.label
  const text = edge ? `${nameOf(edge.from)} → ${nameOf(edge.to)}` : nameOf(id)
  return { type: change.type, id, text: text ?? after.meta.title }
}
