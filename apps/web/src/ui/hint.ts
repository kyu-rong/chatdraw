import type { Editor } from '../editor/editor.ts'
import { locked } from '../shared/access.ts'
import { $ } from '../shared/dom.ts'
import { t } from '../shared/i18n.ts'
import { held } from './shortcuts.ts'

/** Shows what can be done right now in one line below the toolbar. */
export function showHint(edit: Editor) {
  if (locked) return void ($('#hint').textContent = t().viewHint)
  const label = $('#label')
  const writing = label.dataset['hint'] as 'typing' | 'table' | 'naming' | 'writing'
  const { nodes, edges, groups, zones } = edit.picked
  const count = nodes.length + edges.length + groups.length + zones.length
  const { doing, tool } = edit
  const kind =
    doing === 'draw' || doing === 'resize' || doing === 'turn' || doing === 'move' || doing === 'connect'
      ? doing
      : doing === 'grow' || doing === 'rewire' || doing === 'bend'
        ? doing
        : tool === 'area' || tool === 'arrow' || tool === 'eraser' || tool === 'text'
          ? tool
          : tool !== 'select' && tool !== 'hand'
            ? 'shape'
            : count > 1
              ? 'many'
              : nodes.length
                ? 'one'
                : edges.length
                  ? 'edge'
                  : zones.length
                    ? 'zone'
                    : count
                      ? groups[0]?.folded
                        ? 'card'
                        : groups[0]?.template
                          ? 'named'
                          : groups[0]?.around
                            ? 'outline'
                            : 'group'
                      : 'canvas'
  $('#hint').textContent = label.hidden ? t().hints(held)[kind] : t().hints(held)[writing]
}
