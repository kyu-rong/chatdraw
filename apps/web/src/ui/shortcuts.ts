import { formatForDisplay, getHotkeyManager, type RegisterableHotkey } from '@tanstack/hotkeys'
import { hosted, locked } from '../shared/access.ts'
import { isMac } from '../shared/dom.ts'
import { glyph } from '../shared/glyphs.ts'

/**
 * The only definition of shortcuts. Key registration, button marks and the help all follow this table.
 * Mod is Command on macOS and Control elsewhere. The same keys work with a Korean input method.
 * A name in square brackets is a position on the keyboard, for keys whose character changes with Shift or Alt.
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
  add: ['9'],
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
  // The same keys that fold in code editors.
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
/** Includes actions that are only in menus, without a shortcut */
export type Action =
  | Shortcut
  | 'tidy'
  | 'newArea'
  | 'newTable'
  | 'newPerson'
  | 'newIcon'
  | 'addFigure'
  | 'chat'
  | 'home'
  | 'history'
  | 'renew'
  | 'share'
  | 'pngPicked'
  | 'svg'
  | 'svgPicked'
  | 'reverse'
  | 'autoRoute'
  | 'clear'
  | 'cut'
  | 'copy'
  | 'paste'

/** What needs the diagrams or the AI of someone's own computer */
const own = new Set<Action>(['home', 'effort'])
/** What changes nothing for others */
const looking = new Set<Action>(['fit', 'zoomIn', 'zoomOut', 'zoomReset', 'find', 'png', 'svg', 'command', 'help', 'cancel', 'newDiagram', 'share'])
/** Whether the feature exists here at all */
export const offered = (action: Action) => (action === 'renew' ? hosted && !locked : action === 'chat' ? !locked : action === 'share' ? hosted : !(hosted && own.has(action)))
export const allowed = (action: Action) => offered(action) && (!locked || looking.has(action))

export const keyOf = (action: Shortcut, index = 0) => (action === 'help' ? '?' : formatForDisplay((shortcuts[action] as RegisterableHotkey[])[index]!))
const inText = new Set<Shortcut>(['undo', 'redo', 'selectAll'])

export function bindShortcuts(actions: Record<Action, () => void>, enabled: () => boolean) {
  const manager = getHotkeyManager()
  for (const action of Object.keys(shortcuts) as Shortcut[]) {
    if (!allowed(action)) continue
    // Enter while a button has keyboard focus is the key that presses it.
    const free = () => enabled() && !(action === 'label' && document.activeElement?.closest('button, summary, a'))
    // While typing, does not interfere with the undo and keys of the input itself.
    for (const key of shortcuts[action]) manager.register(key, () => actions[action](), { enabled: free, ignoreInputs: inText.has(action) ? true : 'auto' })
  }
  for (const element of document.querySelectorAll<HTMLElement>('[data-action]')) {
    const action = element.dataset['action'] as Action
    element.onclick = () => actions[action]()
    element.hidden = !offered(action)
    ;(element as HTMLButtonElement).disabled = !allowed(action)
    if (action !== 'zoomReset') element.insertAdjacentHTML('afterbegin', glyph(action))
    if (!(action in shortcuts)) continue
    if ('compact' in element.dataset) {
      element.dataset['key'] = keyOf(action as Shortcut) // Shown as a tooltip together with the name.
      if (!('tool' in element.dataset)) continue
    }
    const kbd = document.createElement('kbd')
    // The toolbar has little room, so it shows the number key.
    kbd.textContent = 'tool' in element.dataset ? String(shortcuts[action as Shortcut].at(-1)) : keyOf(action as Shortcut)
    element.append(kbd)
  }
}

/** The name of a key, used in the text of hints and the help. */
export const held = isMac ? { mod: '⌘', alt: '⌥', shift: '⇧' } : { mod: 'Ctrl', alt: 'Alt', shift: 'Shift' }
