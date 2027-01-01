import { isBlank, templateOf } from '@chatdraw/core'
import type { Editor } from '../editor/editor.ts'
import { takesAreas } from '../editor/targets.ts'
import { $ } from '../shared/dom.ts'
import type { SyncClient } from '../shared/sync.ts'
import { allowed, type Action } from './shortcuts.ts'

/** Tells whether a feature applies to the selection. Features unrelated to the selection are always available. */
export function usableNow(edit: Editor, sync: SyncClient) {
  const { nodes, edges, groups, zones } = edit.picked
  const kinds = [nodes.length && 'node', edges.length && 'edge', groups.length && 'group', zones.length && 'zone'].filter(Boolean)
  const rules: Partial<Record<Action, boolean>> = {
    tidy: Object.keys(sync.doc.nodes).length > 1 && groups.every((g) => g.template),
    // On an empty canvas, the structure itself is chosen instead.
    addFigure: !isBlank(sync.doc),
    newArea: takesAreas(sync.doc),
    group: nodes.length + groups.filter((g) => !g.template).length > 0 && !templateOf(sync.doc.meta.template).zones.length,
    ungroup: groups.length > 0 || nodes.some((n) => n.group),
    fold: groups.some((g) => edit.foldable(g.id)) || nodes.some((n) => n.group && edit.foldable(n.group)),
    label: Boolean(edit.selected),
    icon: Boolean(edit.selected) && nodes.length + groups.length > 0,
    emphasis: nodes.length + edges.length + groups.length > 0,
    fitPicked: Boolean(edit.bounds),
    pngPicked: nodes.length + groups.length > 0,
    svgPicked: nodes.length + groups.length > 0,
    reverse: edges.length > 0,
    autoRoute: edges.some((e) => e.route || e.sides || e.labelAt),
  }
  return { kinds, can: (action: Action) => allowed(action) && rules[action] !== false }
}

/** The right-click menu. Shows only items that fit the selection. Call it after the buttons have their actions. */
export function setupContext(edit: Editor, sync: SyncClient, closeLabel: (save: boolean) => void) {
  const overlay = $('#overlay')
  const context = $('#context')
  overlay.oncontextmenu = (e) => {
    e.preventDefault()
    closeLabel(true)
    edit.pick(e)
    const { kinds, can } = usableNow(edit, sync)
    if (!kinds.length) kinds.push('canvas')
    for (const item of context.querySelectorAll<HTMLElement>('[data-for]')) item.hidden = !item.dataset['for']!.split(' ').some((k) => kinds.includes(k)) || !can(item.dataset['action'] as Action)
    context.showPopover()
    const { width, height } = context.getBoundingClientRect()
    Object.assign(context.style, { left: `${Math.max(8, Math.min(e.clientX, innerWidth - width - 8))}px`, top: `${Math.max(8, Math.min(e.clientY, innerHeight - height - 8))}px` })
    context.focus()
  }
  // On macOS the menu opens on press, and an auto-closing popover would vanish on release. So it is closed by hand.
  const closeContext = () => context.matches(':popover-open') && (context.hidePopover(), overlay.focus())
  addEventListener('pointerdown', (e) => !context.contains(e.target as globalThis.Node) && closeContext(), true)
  addEventListener('blur', closeContext)
  for (const button of context.querySelectorAll('button')) {
    const act = button.onclick!
    // The menu has to close first, so that the name input or dialog gets the focus.
    button.onclick = (e) => (closeContext(), act.call(button, e))
  }
  context.onkeydown = (e) => {
    if (e.key === 'Escape' || e.key === 'Tab') closeContext()
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = [...context.querySelectorAll('button')].filter((b) => b.offsetParent)
      const at = items.indexOf(document.activeElement as HTMLButtonElement)
      items.at(e.key === 'ArrowDown' ? (at + 1) % items.length : at < 0 ? -1 : at - 1)!.focus()
    } else return
    e.preventDefault()
  }
}
