import { templates, type Command } from '@chatdraw/core'
import type { View } from '../canvas/view.ts'
import type { Editor } from '../editor/editor.ts'
import { FIRST_COLUMNS } from '../editor/shapes.ts'
import { $ } from '../shared/dom.ts'
import { lang, t } from '../shared/i18n.ts'

/** Adds another figure with its own structure to the canvas. It starts with one shape, whose name is typed right away. */
export function setupFigures(edit: Editor, view: View) {
  const list = $('#figures')
  const add = (template: string) => {
    list.hidePopover()
    const { title, sample, zones, flow } = templates[template]!
    const [group, id] = [crypto.randomUUID(), crypto.randomUUID()]
    const first = { id, group, label: t().unnamed }
    edit.run(
      { type: 'add_section', id: group, label: title[lang()], template },
      flow === 'sets'
        ? { type: 'add_set', ...first }
        : ({ type: 'add_node', ...first, ...(zones.length && { zone: sample.nodes[0]![1] }), ...(template === 'erd' && { columns: FIRST_COLUMNS }) } as Command),
    )
    edit.select(id)
    if (edit.bounds) view.reveal(edit.bounds)
    edit.onEdit(id)
  }
  return () => {
    const heading = Object.assign(document.createElement('h2'), { textContent: t().addFigure })
    list.replaceChildren(heading, ...Object.values(templates).map(({ id, title }) => Object.assign(document.createElement('button'), { textContent: title[lang()], onclick: () => add(id) })))
    list.showPopover()
    list.querySelector('button')!.focus()
  }
}
