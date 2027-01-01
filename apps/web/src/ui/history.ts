import type { VersionInfo } from '@chatdraw/core'
import { room } from '../canvas/renderer.ts'
import { hosted } from '../shared/access.ts'
import { $ } from '../shared/dom.ts'
import { glyph } from '../shared/glyphs.ts'
import { ago, lang, t } from '../shared/i18n.ts'

/** The versions dialog. Previews the diagram by date and restores it. Returns a function that opens it. */
export function setupHistory(user: string) {
  const dialog = $<HTMLDialogElement>('#history')
  const list = $('#history-list')
  const view = $<HTMLImageElement>('#history-view')
  const note = $('#history-note')
  const restore = $<HTMLButtonElement>('#history-restore')
  const name = $<HTMLInputElement>('#history-name')
  let chosen: VersionInfo | undefined

  async function call(path = '', body?: object) {
    note.textContent = ''
    try {
      const response = await fetch(`/api/diagrams/${room}/versions${path}`, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      if (response.status === 409) return void (note.textContent = t().versionsFull)
      if (!response.ok) throw new Error(await response.text())
      return (await response.json()) as VersionInfo[]
    } catch {
      note.textContent = hosted ? t().notLoaded : t().loadFailed
    }
  }
  function choose(version?: VersionInfo) {
    chosen = version
    view.hidden = restore.hidden = !version
    if (version) view.src = `/thumbs/${room}/${version.at}.svg`
    for (const b of list.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset['at'] === String(version?.at)))
  }
  function show(versions: VersionInfo[]) {
    const day = new Intl.DateTimeFormat(lang(), { dateStyle: 'full' })
    const time = new Intl.DateTimeFormat(lang(), { timeStyle: 'short' })
    list.replaceChildren(
      ...[...Map.groupBy(versions, (v) => day.format(v.at))].flatMap(([date, those]) => [
        Object.assign(document.createElement('h2'), { textContent: date }),
        ...those.map((v) => {
          const button = document.createElement('button')
          button.dataset['at'] = String(v.at)
          button.title = ago(v.at)
          button.append(
            Object.assign(document.createElement(v.name ? 'strong' : 'span'), { textContent: v.name ?? t().why[v.why] }),
            Object.assign(document.createElement('small'), { textContent: time.format(v.at) }),
          )
          button.onclick = () => choose(v)
          return button
        }),
      ]),
    )
    if (!versions.length) note.textContent = t().noHistory
    choose(versions[0])
  }

  $('#history-close').innerHTML = glyph('close')
  $('#history-close').onclick = () => dialog.close()
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close())
  $('#history-keep').onsubmit = async (e) => {
    e.preventDefault()
    if (!name.value.trim()) return
    const versions = await call('', { name: name.value })
    if (!versions) return
    name.value = ''
    show(versions)
  }
  restore.onclick = async () => {
    if (chosen && (await call(`/${chosen.at}/restore`, { user }))) dialog.close()
  }

  return async () => {
    name.placeholder = t().versionName
    $('#history-about').textContent = hosted ? t().historyAboutLink : t().historyAbout
    list.replaceChildren()
    choose()
    dialog.showModal()
    const versions = await call()
    if (versions) show(versions)
  }
}
