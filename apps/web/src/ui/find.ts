import { boxOf, standIn, visible } from '@chatdraw/core'
import type { View } from '../canvas/view.ts'
import type { Editor } from '../editor/editor.ts'
import { $ } from '../shared/dom.ts'
import type { SyncClient } from '../shared/sync.ts'

/** The bar for finding shapes by name and note. Returns a function that opens it. */
export function setupFind(edit: Editor, view: View, sync: SyncClient) {
  const find = $<HTMLFormElement>('#find')
  const findQuery = $<HTMLInputElement>('#find-query')
  let findAt = 0
  function seek(step: number) {
    const wanted = findQuery.value.trim().toLowerCase()
    const found = wanted ? Object.values(sync.doc.nodes).filter((n) => `${n.label} ${n.note ?? ''} ${n.columns?.join(' ') ?? ''}`.toLowerCase().includes(wanted)) : []
    findAt = found.length ? (((step ? findAt + step : 0) % found.length) + found.length) % found.length : 0
    $('#find-count').textContent = wanted ? `${found.length ? findAt + 1 : 0} / ${found.length}` : ''
    const hit = found[findAt]
    edit.select(...(hit ? [hit.id] : []))
    // If it is inside a folded group, shows the card.
    if (hit) view.reveal(boxOf(visible(sync.doc).nodes[standIn(sync.doc, hit.id)]!))
  }
  findQuery.oninput = () => seek(0)
  find.onsubmit = (e) => e.preventDefault()
  findQuery.onkeydown = (e) => {
    e.stopPropagation()
    if (e.isComposing) return
    if (e.key === 'Enter') seek(e.shiftKey ? -1 : 1)
    if (e.key !== 'Escape') return
    find.hidden = true
    $('#overlay').focus()
  }

  return () => {
    find.hidden = false
    findQuery.select()
  }
}
