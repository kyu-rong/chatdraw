import { room } from '../canvas/renderer.ts'
import { locked } from '../shared/access.ts'
import { $ } from '../shared/dom.ts'
import { glyph } from '../shared/glyphs.ts'
import { t } from '../shared/i18n.ts'

const dialog = $<HTMLDialogElement>('#share')
const note = $('#share-note')
let hiding = 0
const say = (text: string, good = false) => {
  note.textContent = text
  note.className = good ? 'on good' : 'on'
  clearTimeout(hiding)
  hiding = window.setTimeout(() => (note.className = ''), good ? 1800 : 4000)
}
const show = (card: string, link: string) => {
  const button = $<HTMLButtonElement>(`${card} button`)
  const address = $<HTMLInputElement>(`${card} input`)
  address.hidden = true
  address.value = link
  button.disabled = !link
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link)
      say(t().copied, true)
    } catch {
      // Some browsers refuse. Only then the address is shown, and the keys for copying still work.
      address.hidden = false
      address.select()
      say(t().notCopied)
    }
  }
}
for (const sign of dialog.querySelectorAll<HTMLElement>('[data-sign]')) sign.innerHTML = glyph(sign.dataset.sign!)

/** The links of a diagram on the web. Whoever only has the view link sees only that one. */
export async function openShare() {
  note.className = ''
  $('#share-edit').hidden = $('#share-renew').hidden = locked
  show('#share-view', locked ? location.href : '')
  show('#share-edit', location.href)
  dialog.showModal()
  if (locked) return
  const response = await fetch(`/api/diagrams/${room}/view-link`, { method: 'POST' }).catch(() => undefined)
  if (!response?.ok) return say(t().notLoaded)
  show('#share-view', new URL(((await response.json()) as { path: string }).path, location.href).href)
  // It could not take the focus while it was waiting for its link, and the other one lets anyone edit.
  $('#share-view button').focus()
}
$('#share-renew').onclick = () => {
  dialog.close()
  $<HTMLDialogElement>('#renew').showModal()
}
dialog.addEventListener('click', (e) => e.target === dialog && dialog.close())
