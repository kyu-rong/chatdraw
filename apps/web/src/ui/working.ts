import { $ } from '../shared/dom.ts'

/** Changes even when the AI is done in a moment, so that people see who did it. */
const SHOWN_MS = 1200
/** The AI can also stop without changing anything, and nobody tells the server. */
const GIVEN_UP_MS = 120_000

/** Shows that an AI is changing the diagram, until done is called. */
export function setupWorking() {
  let since = 0
  let hide: ReturnType<typeof setTimeout> | undefined
  const show = (on: boolean) => {
    if (!on) since = 0
    $('#stage').classList.toggle('working', on)
    $('#working').classList.toggle('on', on)
  }
  const endIn = (ms: number) => {
    clearTimeout(hide)
    hide = setTimeout(() => show(false), ms)
  }
  return {
    start() {
      since = performance.now()
      show(true)
      endIn(GIVEN_UP_MS)
    },
    done: () => since && endIn(Math.max(400, SHOWN_MS - (performance.now() - since))),
  }
}
