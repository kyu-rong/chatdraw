import { room } from '../canvas/renderer.ts'
import { locked } from '../shared/access.ts'
import { $ } from '../shared/dom.ts'
import { glyph } from '../shared/glyphs.ts'
import { t } from '../shared/i18n.ts'

const dialog = $<HTMLDialogElement>('#share')
const note = $('#share-note')
const show = (row: string, link: string) => {
  const button = $<HTMLButtonElement>(`${row} .copy`)
  const code = button.querySelector('code')!
  const icon = button.querySelector('span')!
  code.textContent = link || '…'
  button.disabled = !link
  icon.innerHTML = glyph('copy')
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link)
      icon.innerHTML = glyph('done')
      note.textContent = t().copied
    } catch {
      // Some browsers refuse. Then the keys for copying still work.
      getSelection()?.selectAllChildren(code)
    }
  }
}

/** The links of a diagram on the web. Whoever only has the view link sees only that one. */
export async function openShare() {
  note.textContent = ''
  $('#share-edit').hidden = $('#share-renew').hidden = locked
  show('#share-view', locked ? location.href : '')
  show('#share-edit', location.href)
  dialog.showModal()
  if (locked) return
  const response = await fetch(`/api/diagrams/${room}/view-link`, { method: 'POST' }).catch(() => undefined)
  if (!response?.ok) return void (note.textContent = t().notLoaded)
  show('#share-view', new URL(((await response.json()) as { path: string }).path, location.href).href)
  // It could not take the focus while it was waiting for its link, and the other one lets anyone edit.
  $('#share-view .copy').focus()
}
$('#share-renew').onclick = () => {
  dialog.close()
  $<HTMLDialogElement>('#renew').showModal()
}
dialog.addEventListener('click', (e) => e.target === dialog && dialog.close())
