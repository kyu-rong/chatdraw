import { $ } from '../shared/dom.ts'

/** Enough to know whether chatdraw is useful */
const DRAWINGS = 3
/** How many more drawings it takes to ask again after "Not now" */
const AGAIN = 10
/** Lets the person look at the finished drawing first. */
const WAIT_MS = 2000

/** Asks for a GitHub star, only in the published version, until the person goes to GitHub or turns it off in this browser. Returns a function to call after each drawing by the AI. */
export function setupStar() {
  const dialog = $<HTMLDialogElement>('#star')
  const never = () => localStorage.setItem('star', 'never')
  $('#star-later').onclick = () => dialog.close()
  $('#star-go').onclick = () => (never(), dialog.close())
  // The box counts however the dialog is closed, including Esc.
  dialog.onclose = () => $<HTMLInputElement>('#star-never').checked && never()
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close())

  return () => {
    const drawn = Number(localStorage.getItem('drawings') ?? 0) + 1
    localStorage.setItem('drawings', String(drawn))
    if (!import.meta.env.PROD || drawn < Number(localStorage.getItem('star-at') ?? DRAWINGS) || localStorage.getItem('star')) return
    setTimeout(() => {
      // Never in the way of something the person is doing. Then it waits for the next drawing.
      const { activeElement: at } = document
      const typing = (at instanceof HTMLTextAreaElement || at instanceof HTMLInputElement) && at.value
      if (typing || document.querySelector('dialog[open]') || $('#chat-log').ariaBusy === 'true' || localStorage.getItem('star')) return
      localStorage.setItem('star-at', String(drawn + AGAIN))
      dialog.showModal()
    }, WAIT_MS)
  }
}
