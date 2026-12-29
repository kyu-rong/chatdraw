import { boxOf, isBlank, sizeOf, visible, type Command, type Node } from '@chatdraw/core'
import type { View } from '../canvas/view.ts'
import type { Editor } from '../editor/editor.ts'
import { FIRST_COLUMNS, touching } from '../editor/shapes.ts'
import { takesAreas } from '../editor/targets.ts'
import { $ } from '../shared/dom.ts'
import { glyph } from '../shared/glyphs.ts'
import type { SyncClient } from '../shared/sync.ts'
import { keyOf } from './shortcuts.ts'

const GAP = 48

/** The + button, for what cannot be drawn by dragging. Rare things go in its list, so that the toolbar stays short. */
export function setupAdd(edit: Editor, view: View, sync: SyncClient) {
  const list = $('#add')
  const button = $('#add-open')
  button.innerHTML = `${glyph('add')}<kbd>${keyOf('add')}</kbd>`
  button.dataset['key'] = keyOf('add')
  list.addEventListener('beforetoggle', (e) => {
    if ((e as ToggleEvent).newState !== 'open') return
    // On an empty canvas, the structure itself is chosen instead.
    list.querySelector<HTMLElement>('[data-action="addFigure"]')!.hidden = isBlank(sync.doc)
    list.querySelector<HTMLElement>('[data-action="newArea"]')!.hidden = !takesAreas(sync.doc)
    const { left, top, bottom } = button.getBoundingClientRect()
    const low = top > innerHeight / 2 // On a phone the toolbar is at the bottom.
    Object.assign(list.style, { left: `${Math.max(8, Math.min(left, innerWidth - 238))}px`, top: low ? 'auto' : `${bottom + 8}px`, bottom: low ? `${innerHeight - top + 8}px` : 'auto' })
  })
  // Closes before the feature runs, so that it does not take the focus back from the name or the dialog.
  list.addEventListener('click', (e) => (e.target as HTMLElement).closest('button') && list.hidePopover(), true)

  /** The middle of the screen, or next to the selected box, so that adding again makes a row. */
  const spot = ({ w, h }: { w: number; h: number }) => {
    const { nodes } = visible(sync.doc)
    const taken = Object.values(nodes).map(boxOf)
    const [beside] = edit.picked.nodes.slice(-1).map(boxOf)
    const middle = view.toWorld(view.size.w / 2, view.size.h / 2)
    const from = beside ? { x: beside.x + beside.w + GAP, y: beside.y + beside.h / 2 - h / 2 } : { x: middle.x - w / 2, y: middle.y - h / 2 }
    for (let far = 0; ; far++)
      for (let down = 0; down <= far; down++) {
        const at = { x: Math.round(from.x + (far - down) * (w + GAP)), y: Math.round(from.y + down * (h + GAP)) }
        if (!taken.some((box) => touching({ ...at, w, h }, box, 8))) return at
      }
  }
  /** Adds a box and types its name right away. */
  const add = (fields: Partial<Node>) => {
    const node = { id: crypto.randomUUID(), label: '', ...fields }
    edit.run({ type: 'add_node', ...node, ...spot(sizeOf({ ...node, x: 0, y: 0 })) } as Command)
    edit.setTool('select')
    edit.select(node.id)
    if (edit.bounds) view.reveal(edit.bounds)
    edit.onEdit(node.id)
  }
  return {
    add,
    table: () => add({ columns: FIRST_COLUMNS }),
    open() {
      list.showPopover()
      list.querySelector('button')!.focus()
    },
  }
}
