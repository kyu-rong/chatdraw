import { formatForDisplay, getHotkeyManager, type RegisterableHotkey } from '@tanstack/hotkeys'

/**
 * 단축키의 유일한 정의. 키 등록과 버튼의 표시가 모두 이 표를 따른다.
 * Mod는 macOS에서 Command, 그 밖에서는 Control이다. 한글 입력 상태에서도 같은 키로 동작한다.
 */
export const shortcuts = {
  select: ['V'],
  hand: ['H'],
  box: ['R'],
  arrow: ['A'],
  label: ['Enter'],
  icon: ['I'],
  emphasis: ['E'],
  remove: ['Delete', 'Backspace'],
  fit: ['0'],
  zoomIn: ['Mod+='],
  zoomOut: ['Mod+-'],
  zoomReset: ['Mod+0'],
  selectAll: ['Mod+A'],
  chat: ['C'],
  cancel: ['Escape'],
  undo: ['Mod+Z'],
  redo: ['Mod+Shift+Z', 'Control+Y'],
} satisfies Record<string, [RegisterableHotkey, ...RegisterableHotkey[]]>

export type Action = keyof typeof shortcuts

export function bindShortcuts(actions: Record<Action, () => void>, enabled: () => boolean) {
  const manager = getHotkeyManager()
  for (const action of Object.keys(shortcuts) as Action[]) {
    // 글자를 입력하는 중에는 입력창 고유의 실행 취소와 키 입력을 방해하지 않는다.
    for (const key of shortcuts[action]) manager.register(key, () => actions[action](), { enabled, ignoreInputs: action === 'undo' || action === 'redo' || action === 'selectAll' ? true : 'auto' })
  }
  for (const element of document.querySelectorAll<HTMLElement>('[data-action]')) {
    const key = formatForDisplay(shortcuts[element.dataset['action'] as Action][0])
    if ('compact' in element.dataset) {
      element.dataset['key'] = key // 이름과 함께 도움말로 보여 준다.
      continue
    }
    const kbd = document.createElement('kbd')
    kbd.textContent = key
    element.append(' ', kbd)
  }
}
