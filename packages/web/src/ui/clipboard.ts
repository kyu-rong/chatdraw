import type { Clip } from '../editor/clip.ts'
import type { Editor } from '../editor/editor.ts'

const CLIP = 'chatdraw/clip'
const typing = () => document.activeElement?.closest('input, textarea, select, dialog') || getSelection()?.toString()

/** Uses the clipboard of the operating system, so things can be moved to other diagrams or windows. */
export function setupClipboard(edit: Editor, on: { remove(): void; drawText(at: { x: number; y: number }, text: string): void }) {
  function copyOut(e: ClipboardEvent) {
    const clip = typing() ? undefined : edit.copy()
    if (!clip) return
    e.preventDefault()
    e.clipboardData?.setData('text/plain', JSON.stringify({ type: CLIP, ...clip }))
    return true
  }
  document.addEventListener('copy', copyOut)
  document.addEventListener('cut', (e) => copyOut(e) && on.remove())
  document.addEventListener('paste', (e) => {
    if (typing()) return
    e.preventDefault()
    pasteText(e.clipboardData?.getData('text/plain') ?? '')
  })
  function pasteText(text: string) {
    try {
      const clip = JSON.parse(text) as (Clip & { type: string }) | null
      if (clip?.type === CLIP) return clip.nodes.length ? edit.paste(clip) : undefined
    } catch {
      // It was not copied from this app.
    }
    // Text copied elsewhere is pasted as text.
    if (text.trim()) on.drawText(edit.spot, text.trim().slice(0, 5000))
  }

  return pasteText
}
