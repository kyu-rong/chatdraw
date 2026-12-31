import { standIn, templateIn, zoneAt } from '@chatdraw/core'
import type { View } from '../canvas/view.ts'
import type { Editor } from '../editor/editor.ts'
import { zoneOf } from '../editor/shapes.ts'
import { $ } from '../shared/dom.ts'
import type { SyncClient } from '../shared/sync.ts'

/** The bar for finding anything on the canvas by its words. Returns a function that opens it. */
export function setupFind(edit: Editor, view: View, sync: SyncClient) {
  const find = $<HTMLFormElement>('#find')
  const findQuery = $<HTMLInputElement>('#find-query')
  let findAt = 0
  /** Everything on the canvas that has words, with the shape that shows it. If it is inside a folded group, that is the card. */
  function* named() {
    const { nodes, groups, edges, zones, meta } = sync.doc
    for (const { id, label, note, columns } of Object.values(nodes)) yield { id: standIn(sync.doc, id), words: [label, note, columns?.join(' ')] }
    for (const { id, label, note } of Object.values(groups)) yield { id: standIn(sync.doc, id), words: [label, note] }
    const shown = new Map(view.scene.shapes.map((s) => [s.id, s]))
    for (const { id, label, from } of Object.values(edges)) yield { id: shown.has(id) ? id : standIn(sync.doc, from), words: [label] }
    for (const { id, kind } of shown.values()) {
      if (kind !== 'zone') continue
      const key = zoneOf(id)!
      const { section, zone } = zoneAt(key)
      yield { id, words: [zones[key]?.title ?? templateIn(sync.doc, section).zones.find((z) => z.id === zone)!.title[meta.lang]] }
    }
  }
  function seek(step: number) {
    const wanted = findQuery.value.trim().toLowerCase()
    const found = wanted ? [...named()].filter(({ words }) => words.filter(Boolean).join(' ').toLowerCase().includes(wanted)) : []
    findAt = found.length ? (((step ? findAt + step : 0) % found.length) + found.length) % found.length : 0
    $('#find-count').textContent = wanted ? `${found.length ? findAt + 1 : 0} / ${found.length}` : ''
    const hit = found[findAt]
    edit.select(...(hit ? [hit.id] : []))
    const shape = hit && view.scene.shapes.find((s) => s.id === hit.id)
    if (!shape) return
    // A group or an arrow can be larger than the screen, so its name has to come into view.
    const name = shape.kind !== 'node' && shape.prims.find((p) => p.kind === 'text')
    view.reveal(name ? { x: shape.x + name.x, y: shape.y + name.y, w: 0, h: 0 } : shape.bounds)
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
