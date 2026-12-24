import type { Clip } from '../editor/clip.ts'
import type { Editor } from '../editor/editor.ts'

const CLIP = 'any-draw/clip'
const typing = () => document.activeElement?.closest('input, textarea, select, dialog') || getSelection()?.toString()

/** 운영체제의 클립보드를 쓰므로 다른 그림이나 다른 창으로도 옮길 수 있다. */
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
      // 이 앱에서 복사한 것이 아니다.
    }
    // 다른 곳에서 복사한 글은 글자로 붙인다.
    if (text.trim()) on.drawText(edit.spot, text.trim().slice(0, 5000))
  }

  return pasteText
}
