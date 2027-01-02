import type { ServerResponse } from 'node:http'
import { pickLang } from '@chatdraw/core'
import { words } from './words.ts'

/** The link is the only key, so it must not end up in a search engine, a cache or another website. */
export const SECRET = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff' }
const HTML = {
  ...SECRET,
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
const langOf = (accepted = '') => pickLang(accepted.split(',').map((tag) => tag.trim()))

const page = (lang: string, title: string, body: string) => `<!doctype html>
<html lang="${lang}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${escape(title)}</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; flex-direction: column; font: 16px/1.5 system-ui, sans-serif; color: #1f1f1f; background: #fff }
  .picture { flex: 1; min-height: 0; display: grid; place-items: center }
  img { max-width: 100%; max-height: 100vh }
  .edit img { max-height: calc(100vh - 150px) }
  main { margin: auto; padding: 24px; max-width: 420px; word-break: keep-all; text-wrap: pretty }
  aside { padding: 14px 24px; border-bottom: 1px solid #e5e5e5; font-size: 14px; word-break: keep-all; text-wrap: pretty }
  h1 { margin: 0 0 8px; font-size: 20px }
  aside h1 { margin: 0; font-size: 15px }
  p { margin: 0; color: #666 }
  details { margin-top: 6px }
  summary { width: fit-content; cursor: pointer; color: #666 }
  button { margin-top: 8px; padding: 6px 12px; border: 1px solid #ccc; border-radius: 8px; background: #fff; font: inherit; cursor: pointer }
  button:hover { background: #f5f5f5 }
</style>
${body}
</html>`

/** A page that only says why there is no drawing */
export function sendReason(res: ServerResponse, accepted: string | undefined, reason: 'gone' | 'busy') {
  const lang = langOf(accepted)
  const { [reason]: title, [`${reason}Why` as const]: why } = words[lang]
  res.writeHead(reason === 'gone' ? 404 : 429, { ...HTML, ...(reason === 'busy' && { 'retry-after': '60' }) }).end(page(lang, title, `<main><h1>${title}</h1><p>${why}</p></main>`))
}

export function sendDiagram(res: ServerResponse, accepted: string | undefined, title: string, key: string, edit: boolean) {
  const lang = langOf(accepted)
  const w = words[lang]
  const about = `<aside><h1>${w.edit}</h1><p>${w.editHow}</p><details><summary>${w.leaked}</summary><p>${w.leakedWhy}</p><form method="post" action="/e/${key}/renew"><button>${w.renew}</button></form></details></aside>`
  res.writeHead(200, HTML).end(page(lang, title, `${edit ? about : ''}<div class="picture${edit ? ' edit' : ''}"><img src="/d/${key}/picture.svg" alt="${escape(title)}"></div>`))
}
