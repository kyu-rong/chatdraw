import { iconUrl } from '../canvas/renderer.ts'
import type { Editor } from '../editor/editor.ts'
import { zoneOf } from '../editor/shapes.ts'
import { $ } from '../shared/dom.ts'
import { t } from '../shared/i18n.ts'
import type { SyncClient } from '../shared/sync.ts'

/** 아이콘을 찾아 고르거나 추가하는 창. 창을 여는 함수를 돌려준다. */
export function setupIcons(edit: Editor, sync: SyncClient) {
  const icons = $<HTMLDialogElement>('#icons')
  const query = $<HTMLInputElement>('#icon-query')
  let searching = 0
  const setIcon = (icon: string | null) => {
    const id = edit.selected
    if (id && sync.doc.nodes[id]) edit.run({ type: 'update_node', id, icon })
    else if (id && sync.doc.groups[id]) edit.run({ type: 'update_group', id, icon })
    icons.close()
  }
  const iconNote = $('#icon-note')
  const findIcons = async () => {
    const turn = ++searching
    const found = (await (await fetch(`/api/icons?q=${encodeURIComponent(query.value)}`)).json()) as string[]
    if (turn !== searching) return // 늦게 도착한 이전 검색 결과
    iconNote.textContent = found.length ? '' : query.value.trim() ? t().noIcon : t().addIconHint
    $('#icon-results').replaceChildren(
      ...found.map((id) => {
        const button = document.createElement('button')
        const image = new Image()
        image.src = iconUrl(id)
        image.alt = button.title = id.split(':')[1]!.replace(id.startsWith('mine:') ? /-[0-9a-f]{8}$/ : '', '')
        button.append(image)
        button.onclick = () => setIcon(id)
        return button
      }),
    )
  }
  query.oninput = findIcons
  const iconFile = $<HTMLInputElement>('#icon-file')
  $('#icon-add').onclick = () => iconFile.click()
  iconFile.onchange = async () => {
    const file = iconFile.files?.[0]
    iconFile.value = '' // 같은 파일을 다시 골라도 알 수 있게 한다.
    if (!file) return
    const res = await fetch('/api/icons', { method: 'POST', body: JSON.stringify({ name: file.name, svg: await file.text() }) }).catch(() => undefined)
    if (res?.ok) setIcon((await res.json()) as string)
    else iconNote.textContent = t().badIcon
  }
  $('#icon-clear').onclick = () => setIcon(null)
  icons.onclick = (e) => e.target === icons && icons.close()

  return () => {
    if (!edit.selected || sync.doc.edges[edit.selected] || zoneOf(edit.selected)) return
    query.value = ''
    $('#icon-results').replaceChildren()
    icons.showModal()
    void findIcons()
  }
}
