import { $ } from '../shared/dom.ts'
import { glyph } from '../shared/glyphs.ts'

const commands = {
  claude: `claude mcp add --transport http chatdraw ${location.origin}/mcp`,
  codex: `codex mcp add chatdraw --url ${location.origin}/mcp`,
}

/** The dialog for drawing from another AI tool: pick the tool, then copy the command and the request. */
export function setupTools() {
  const dialog = $<HTMLDialogElement>('#tools')
  const pick = (app: keyof typeof commands) => {
    $('#connect').textContent = commands[app]
    for (const button of dialog.querySelectorAll<HTMLElement>('[data-app]')) button.setAttribute('aria-pressed', String(button.dataset['app'] === app))
  }
  for (const button of dialog.querySelectorAll<HTMLElement>('[data-app]')) button.onclick = () => pick(button.dataset['app'] as keyof typeof commands)
  for (const button of dialog.querySelectorAll<HTMLElement>('.copy')) {
    const icon = button.querySelector('span')!
    icon.innerHTML = glyph('copy')
    button.onclick = async () => {
      await navigator.clipboard.writeText(button.querySelector('code')!.textContent)
      icon.innerHTML = glyph('done')
      setTimeout(() => (icon.innerHTML = glyph('copy')), 1500)
    }
  }
  $('#tools-close').innerHTML = glyph('close')
  $('#tools-close').onclick = () => dialog.close()
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close())
  $('#tools-open').onclick = () => dialog.showModal()
  pick('claude')
}
