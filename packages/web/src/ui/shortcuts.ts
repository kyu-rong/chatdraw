import { formatForDisplay, getHotkeyManager, type RegisterableHotkey } from '@tanstack/hotkeys'
import { isMac } from '../shared/dom.ts'
import { glyph } from '../shared/glyphs.ts'

/**
 * 단축키의 유일한 정의. 키 등록, 버튼의 표시, 도움말이 모두 이 표를 따른다.
 * Mod는 macOS에서 Command, 그 밖에서는 Control이다. 한글 입력 상태에서도 같은 키로 동작한다.
 * 대괄호로 감싼 이름은 키보드의 자리를 뜻한다. Shift나 Alt와 함께 누르면 글자가 달라지는 키에 쓴다.
 */
export const shortcuts = {
  select: ['V', '1'],
  hand: ['H'],
  rect: ['R', '2'],
  diamond: ['D', '3'],
  ellipse: ['O', '4'],
  pill: ['6'],
  arrow: ['A', '5'],
  text: ['T', '8'],
  eraser: ['E', '0'],
  lock: ['Q'],
  label: ['Enter'],
  icon: ['I'],
  emphasis: ['Shift+E'],
  link: ['Mod+K'],
  duplicate: ['Mod+D'],
  remove: ['Delete', 'Backspace'],
  selectAll: ['Mod+A'],
  group: ['Mod+G'],
  ungroup: ['Mod+Shift+G'],
  // 코드 편집기에서 접는 키와 같다.
  fold: ['Mod+Alt+[BracketLeft]'],
  copyLook: ['Mod+Alt+[KeyC]'],
  pasteLook: ['Mod+Alt+[KeyV]'],
  back: ['Mod+Shift+[BracketLeft]'],
  down: ['Mod+[BracketLeft]'],
  up: ['Mod+[BracketRight]'],
  front: ['Mod+Shift+[BracketRight]'],
  undo: ['Mod+Z'],
  redo: ['Mod+Shift+Z', 'Control+Y'],
  fit: ['Shift+[Digit1]'],
  fitPicked: ['Shift+[Digit2]'],
  zoomIn: ['Mod+='],
  zoomOut: ['Mod+-'],
  zoomReset: ['Mod+0'],
  find: ['Mod+F'],
  png: ['Mod+Shift+E'],
  command: ['/'],
  newDiagram: ['N'],
  effort: ['Mod+Shift+[Period]'],
  help: ['Shift+[Slash]'],
  cancel: ['Escape'],
} satisfies Record<string, [RegisterableHotkey, ...RegisterableHotkey[]]>

export type Shortcut = keyof typeof shortcuts
/** 단축키 없이 메뉴에서만 쓰는 동작까지 더한 것 */
export type Action = Shortcut | 'chat' | 'home' | 'history' | 'svg' | 'autoRoute' | 'clear' | 'cut' | 'copy' | 'paste'

export const keyOf = (action: Shortcut, index = 0) => (action === 'help' ? '?' : formatForDisplay((shortcuts[action] as RegisterableHotkey[])[index]!))
const inText = new Set<Shortcut>(['undo', 'redo', 'selectAll'])

export function bindShortcuts(actions: Record<Action, () => void>, enabled: () => boolean) {
  const manager = getHotkeyManager()
  for (const action of Object.keys(shortcuts) as Shortcut[]) {
    // 키보드로 버튼에 와 있을 때의 Enter는 그 버튼을 누르는 키다.
    const free = () => enabled() && !(action === 'label' && document.activeElement?.closest('button, summary, a'))
    // 글자를 입력하는 중에는 입력창 고유의 실행 취소와 키 입력을 방해하지 않는다.
    for (const key of shortcuts[action]) manager.register(key, () => actions[action](), { enabled: free, ignoreInputs: inText.has(action) ? true : 'auto' })
  }
  for (const element of document.querySelectorAll<HTMLElement>('[data-action]')) {
    const action = element.dataset['action'] as Action
    element.onclick = () => actions[action]()
    if (action !== 'zoomReset') element.insertAdjacentHTML('afterbegin', glyph(action))
    if (!(action in shortcuts)) continue
    if ('compact' in element.dataset) {
      element.dataset['key'] = keyOf(action as Shortcut) // 이름과 함께 도움말로 보여 준다.
      if (!('tool' in element.dataset)) continue
    }
    const kbd = document.createElement('kbd')
    // 도구 막대에는 자리가 좁으므로 숫자 키를 보여 준다.
    kbd.textContent = 'tool' in element.dataset ? String(shortcuts[action as Shortcut].at(-1)) : keyOf(action as Shortcut)
    element.append(kbd)
  }
}

/** 누르는 키의 이름. 안내와 도움말의 문장에 넣는다. */
export const held = isMac ? { mod: '⌘', alt: '⌥', shift: '⇧' } : { mod: 'Ctrl', alt: 'Alt', shift: 'Shift' }
