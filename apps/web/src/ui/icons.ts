import { iconUrl, room } from '../canvas/renderer.ts'
import type { Editor } from '../editor/editor.ts'
import { zoneOf } from '../editor/shapes.ts'
import { hosted } from '../shared/access.ts'
import { $ } from '../shared/dom.ts'
import { t } from '../shared/i18n.ts'
import type { SyncClient } from '../shared/sync.ts'

/** Shown before anything is searched, so that the dialog does not open empty */
const COMMON = [
  ...['user', 'smartphone', 'globe', 'server', 'database', 'cloud', 'mail', 'lock', 'credit-card'].map((name) => `lucide:${name}`),
  ...['aws-lambda', 'aws-s3', 'postgresql', 'redis', 'kafka-icon', 'docker-icon', 'kubernetes', 'github-icon', 'slack-icon'].map((name) => `logos:${name}`),
]

/** On someone's own computer all diagrams share the icons they added. */
const api = hosted ? `/api/diagrams/${room}/icons` : '/api/icons'

/** The dialog for finding or adding icons. Returns a function that opens it, for the selected box or for a new one. */
export function setupIcons(edit: Editor, sync: SyncClient, toPeople: () => void) {
  const icons = $<HTMLDialogElement>('#icons')
  const query = $<HTMLInputElement>('#icon-query')
  let searching = 0
  let add: ((fields: { icon: string }) => void) | undefined
  const setIcon = (icon: string | null) => {
    icons.close()
    if (add) return icon && add({ icon })
    const id = edit.selected
    if (id && sync.doc.nodes[id]) edit.run({ type: 'update_node', id, icon })
    else if (id && sync.doc.groups[id]) edit.run({ type: 'update_group', id, icon })
  }
  const iconNote = $('#icon-note')
  const findIcons = async () => {
    const turn = ++searching
    const searched = query.value.trim()
    const own = (await (await fetch(`${api}?q=${encodeURIComponent(query.value)}`)).json()) as string[]
    if (turn !== searching) return // Results of an earlier search that arrived late
    const found = searched ? own : [...own, ...COMMON]
    iconNote.textContent = !searched ? t().addIconHint : found.length ? '' : t().noIcon
    $('#icon-results').replaceChildren(
      ...found.map((id) => {
        const button = document.createElement('button')
        const image = new Image()
        image.src = iconUrl(id)
        image.alt = button.title = id.split(':')[1]!.replace(id.startsWith('mine:') ? /-[0-9a-f]{8}$/ : id.startsWith('people:') ? /(-\d)+$/ : '', '')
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
    iconFile.value = '' // Notices even when the same file is chosen again.
    if (!file) return
    const res = await fetch(api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: file.name, svg: await file.text() }) }).catch(() => undefined)
    if (res?.ok) setIcon((await res.json()) as string)
    else iconNote.textContent = res?.status === 409 ? t().iconsFull : res?.status === 429 ? t().tooMany : res ? t().badIcon : hosted ? t().notLoaded : t().loadFailed
  }
  $('#icon-clear').onclick = () => setIcon(null)
  $('#icon-people').onclick = () => {
    icons.close()
    toPeople()
  }
  // Not onclick, because returning false there would also stop the button from asking for a file.
  icons.addEventListener('click', (e) => e.target === icons && icons.close())

  return (adding?: typeof add) => {
    add = adding
    if (!add && (!edit.selected || sync.doc.edges[edit.selected] || zoneOf(edit.selected))) return
    $('#icon-clear').hidden = Boolean(add)
    // Only a box can be a picture of people.
    $('#icon-people').hidden = Boolean(add) || !sync.doc.nodes[edit.selected!]
    query.value = ''
    $('#icon-results').replaceChildren()
    icons.showModal()
    void findIcons()
  }
}
