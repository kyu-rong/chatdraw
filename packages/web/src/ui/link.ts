import { linkSchema, type Command } from '@any-draw/core'
import type { Editor } from '../editor/editor.ts'
import { $ } from '../shared/dom.ts'
import { t } from '../shared/i18n.ts'

/** 도형에 주소를 다는 창. 창을 여는 함수를 돌려준다. */
export function setupLink(edit: Editor) {
  const linkDialog = $<HTMLDialogElement>('#link')
  const linkUrl = $<HTMLInputElement>('#link-url')
  const linkNote = $('#link-note')
  const setLink = (link: string | null) => {
    edit.run(...edit.picked.nodes.map(({ id }): Command => ({ type: 'style', id, link })))
    linkDialog.close()
  }
  linkDialog.querySelector('form')!.onsubmit = (e) => {
    e.preventDefault()
    const text = linkUrl.value.trim()
    if (!text) return setLink(null)
    const url = linkSchema.safeParse(/^[a-z][a-z\d+.-]*:/i.test(text) && !/^[^/]*:\d/.test(text) ? text : `https://${text}`)
    if (url.success) setLink(url.data)
    else linkNote.textContent = t().badLink
  }
  $('#link-clear').onclick = () => setLink(null)
  linkDialog.addEventListener('click', (e) => e.target === linkDialog && linkDialog.close())

  return () => {
    const [first] = edit.picked.nodes
    if (!first) return
    linkUrl.value = first.link ?? ''
    linkNote.textContent = ''
    $('#link-clear').hidden = !first.link
    linkDialog.showModal()
    linkUrl.select()
  }
}
