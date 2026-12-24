import { templateOf } from '@any-draw/core'
import type { Editor } from '../editor/editor.ts'
import { $ } from '../shared/dom.ts'
import type { SyncClient } from '../shared/sync.ts'
import type { Action } from './shortcuts.ts'

/** 지금 고른 것에 쓸 수 있는 기능인지 알려 준다. 고른 것과 관계없는 기능은 언제나 쓸 수 있다. */
export function usableNow(edit: Editor, sync: SyncClient) {
  const { nodes, edges, groups, zones } = edit.picked
  const kinds = [nodes.length && 'node', edges.length && 'edge', groups.length && 'group', zones.length && 'zone'].filter(Boolean)
  const rules: Partial<Record<Action, boolean>> = {
    group: nodes.length > 0 && !templateOf(sync.doc.meta.template).zones.length,
    ungroup: groups.length > 0 || nodes.some((n) => n.group),
    fold: groups.some((g) => edit.foldable(g.id)) || nodes.some((n) => n.group && edit.foldable(n.group)),
    label: Boolean(edit.selected),
    icon: Boolean(edit.selected) && nodes.length + groups.length > 0,
    emphasis: nodes.length + edges.length > 0,
    fitPicked: Boolean(edit.bounds),
    autoRoute: edges.some((e) => e.route || e.labelAt),
  }
  return { kinds, can: (action: Action) => rules[action] !== false }
}

/** 오른쪽 클릭 메뉴. 고른 것에 맞는 항목만 보여 준다. 버튼에 동작을 붙인 뒤에 불러야 한다. */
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
  // macOS는 누르는 순간 메뉴가 열려, 자동으로 닫히는 popover는 손을 떼자마자 사라진다. 그래서 직접 닫는다.
  const closeContext = () => context.matches(':popover-open') && (context.hidePopover(), overlay.focus())
  addEventListener('pointerdown', (e) => !context.contains(e.target as globalThis.Node) && closeContext(), true)
  addEventListener('blur', closeContext)
  for (const button of context.querySelectorAll('button')) {
    const act = button.onclick!
    // 메뉴를 먼저 닫아야 이름 입력창이나 대화 상자가 초점을 받는다.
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
