import type { Editor } from '../editor/editor.ts'
import { $ } from '../shared/dom.ts'
import { t } from '../shared/i18n.ts'
import { held } from './shortcuts.ts'

/** 지금 할 수 있는 조작을 도구 막대 아래에 한 줄로 알려 준다. */
export function showHint(edit: Editor) {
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
        : tool === 'arrow' || tool === 'eraser' || tool === 'text'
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
                        : 'named'
                      : 'canvas'
  $('#hint').textContent = label.hidden ? t().hints(held)[kind] : t().hints(held)[writing]
}
