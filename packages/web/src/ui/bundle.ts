import { bundled, type Command, type Node } from '@chatdraw/core'
import type { View } from '../canvas/view.ts'
import type { Editor } from '../editor/editor.ts'
import type { Point } from '../editor/gesture.ts'
import { $ } from '../shared/dom.ts'
import { t } from '../shared/i18n.ts'
import type { SyncClient } from '../shared/sync.ts'

/** A list of the arrows merged into one line at a folded card. Choosing one unfolds the card and goes to that arrow. */
export function setupBundle(edit: Editor, view: View, sync: SyncClient, nameOf: (n: Node) => string) {
  const list = $('#bundle')
  const open = (id: string) => {
    list.hidePopover()
    const { nodes, edges, groups } = sync.doc
    const edge = edges[id]
    if (!edge) return
    const folded = new Set<string>()
    for (const end of [edge.from, edge.to]) for (let g = nodes[end]!.group; g; g = groups[g]?.parent) if (groups[g]?.folded) folded.add(g)
    edit.run(...[...folded].map((g): Command => ({ type: 'update_group', id: g, folded: false })))
    edit.select(id)
    const shape = view.scene.shapes.find((s) => s.id === id)
    if (shape) view.reveal(shape.bounds)
    $('#overlay').focus()
  }
  return (id: string, at: Point) => {
    const edges = bundled(sync.doc, id)
    const heading = document.createElement('h2')
    heading.textContent = t().merged(edges.length)
    list.replaceChildren(
      heading,
      ...edges.map((e) => {
        const button = document.createElement('button')
        const { nodes } = sync.doc
        button.textContent = `${nameOf(nodes[e.from]!)} → ${nameOf(nodes[e.to]!)}${e.label ? ` · ${e.label}` : ''}`
        button.onclick = () => open(e.id)
        return button
      }),
    )
    // Keeps the click being handled from closing the list it just opened.
    setTimeout(() => {
      list.showPopover()
      const { width, height } = list.getBoundingClientRect()
      Object.assign(list.style, { left: `${Math.min(at.x + 8, innerWidth - width - 8)}px`, top: `${Math.min(at.y + 8, innerHeight - height - 8)}px` })
    })
  }
}
