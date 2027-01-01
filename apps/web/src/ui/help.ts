import { $ } from '../shared/dom.ts'
import { t } from '../shared/i18n.ts'
import { allowed, held, keyOf, shortcuts, type Shortcut } from './shortcuts.ts'

const help = $<HTMLDialogElement>('#help')
/** The dialog that lists all controls and shortcuts */
export function showHelp() {
  const section = (title: string, rows: (readonly [string, string])[]) => {
    const box = document.createElement('section')
    const heading = document.createElement('h2')
    heading.textContent = title
    const list = document.createElement('dl')
    for (const [name, keys] of rows) {
      const [dt, dd] = [document.createElement('dt'), document.createElement('dd')]
      dt.textContent = name
      dd.textContent = keys
      list.append(dt, dd)
    }
    box.append(heading, list)
    return box
  }
  const m = t()
  const keys = (...names: Exclude<Shortcut, 'cancel'>[]) => names.filter(allowed).map((name) => [m[name], shortcuts[name].map((_, i) => keyOf(name, i)).join(' · ')] as const)
  const columns = document.createElement('div')
  columns.append(
    section(m.start, keys('command', 'newDiagram')),
    section(m.tools, keys('select', 'hand', 'rect', 'diamond', 'ellipse', 'pill', 'arrow', 'text', 'eraser', 'add', 'lock')),
    section(m.gestures, m.moves(held)),
    section(m.edit, [
      ...keys('label', 'icon', 'emphasis', 'link', 'duplicate'),
      [m.clipboard, `${held.mod} C · X · V`],
      ...keys('copyLook', 'pasteLook', 'remove', 'selectAll', 'group', 'ungroup', 'fold', 'back', 'down', 'up', 'front', 'undo', 'redo'),
    ]),
    section(m.view, keys('fit', 'fitPicked', 'zoomIn', 'zoomOut', 'zoomReset', 'find', 'png', 'effort', 'help')),
  )
  help.replaceChildren(columns)
  help.showModal()
}
help.addEventListener('click', (e) => e.target === help && help.close())
