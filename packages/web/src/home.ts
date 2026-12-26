import './style.css'
import type { DiagramInfo } from '@chatdraw/core'
import { getHotkeyManager } from '@tanstack/hotkeys'
import { $ } from './shared/dom.ts'
import { ago, setupLanguage, t, titleOf } from './shared/i18n.ts'

/** The home screen. Shows all diagrams, most recently changed first. */
const search = $<HTMLInputElement>('#search')
let diagrams: DiagramInfo[] | undefined
let failed = false

function card({ id, title, updated }: DiagramInfo, found?: string) {
  const link = document.createElement('a')
  link.href = `/d/${id}`
  const picture = Object.assign(new Image(), { alt: '', loading: 'lazy', src: `/thumbs/${id}.svg?${Math.round(updated)}` })
  // A broken file shows only its name, without a picture.
  picture.onerror = () => picture.removeAttribute('src')
  const name = document.createElement('strong')
  name.textContent = titleOf(title)
  const when = document.createElement('small')
  when.textContent = found ? t().inside(found) : ago(updated)
  when.title = new Date(updated).toLocaleString(document.documentElement.lang)
  link.append(picture, name, when)
  return link
}
function render() {
  const wanted = search.value.trim().toLowerCase()
  const cards = (diagrams ?? []).flatMap((d) => {
    if (!wanted || titleOf(d.title).toLowerCase().includes(wanted) || d.id.includes(wanted)) return [card(d)]
    const word = d.words.find((w) => w.toLowerCase().includes(wanted))
    return word ? [card(d, word)] : []
  })
  $('#diagrams').replaceChildren(...cards)
  $('#note').textContent = failed ? t().loadFailed : !diagrams || cards.length ? '' : wanted ? t().noDiagram : t().firstDiagram
}
async function load() {
  try {
    diagrams = (await (await fetch('/api/diagrams')).json()) as DiagramInfo[]
    failed = false
  } catch {
    failed = true
  }
  render()
}

search.oninput = render
search.onkeydown = (e) => {
  if (e.isComposing) return
  if (e.key === 'Enter') $('#diagrams a')?.click()
  if (e.key === 'Escape') search.blur()
}
getHotkeyManager().register('N', () => $('#new').click())
getHotkeyManager().register('/', () => search.focus())
// Refreshes by itself when coming back after drawing in another tab, or with the back button.
document.addEventListener('visibilitychange', () => document.hidden || void load())
addEventListener('pageshow', (e) => e.persisted && void load())
const translate = () => {
  search.placeholder = t().findDiagram
  render()
}
setupLanguage($('#language'), translate)
translate()
void load()
