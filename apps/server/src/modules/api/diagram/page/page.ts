import { readFileSync } from 'node:fs'
import type { ServerResponse } from 'node:http'
import { pickLang, type Doc } from '@chatdraw/core'
import type { Access } from '../../../domain/diagram/model/share-key.ts'
import { words } from './words.ts'

/** The link is the only key, so it must not end up in a search engine, a cache or another website. */
export const SECRET = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff' }
/** The words in a picture come from strangers. Even opened on its own, it can run nothing. */
export const PICTURE = { 'content-type': 'image/svg+xml; charset=utf-8', 'content-security-policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox" }
export const HTML = {
  ...SECRET,
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy':
    "default-src 'none'; img-src 'self' data:; script-src 'self'; connect-src 'self'; font-src 'self'; style-src 'self' 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
}

export const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

const REASON = `<style>
  body { margin: 0; min-height: 100vh; display: flex; font: 16px/1.5 system-ui, sans-serif; color: #1f1f1f; background: #fff }
  main { margin: auto; padding: 24px; max-width: 420px; word-break: keep-all; text-wrap: pretty }
  h1 { margin: 0 0 8px; font-size: 20px }
  p { margin: 0; color: #666 }
</style>`
const STATUS = { gone: 404, busy: 429, broken: 503 }
/** A page that only says why there is no drawing */
export function sendReason(res: ServerResponse, accepted: string | undefined, reason: keyof typeof STATUS) {
  const lang = pickLang((accepted ?? '').split(',').map((tag) => tag.trim()))
  const { [reason]: title, [`${reason}Why` as const]: why } = words[lang]
  res.writeHead(STATUS[reason], { ...HTML, ...(reason !== 'gone' && { 'retry-after': '60' }) }).end(`<!doctype html>
<html lang="${lang}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${title}</title>
${REASON}
<main><h1>${title}</h1><p>${why}</p></main>
</html>`)
}

/** The editor, written by vite.hosted.config.ts of apps/web */
let editor: string | undefined
/** What a messenger shows under a link to a diagram. The drawing itself is not in it, because these pictures are kept by others. */
const card = (title: string, text: string, url: string) => `<meta name="description" content="${text}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${text}">
<meta property="og:image" content="${url}/live/card.png">
<meta name="twitter:card" content="summary_large_image">`
/** The same editor for both links. With the view link everything in it is locked, and the server takes no changes either. */
export function sendDiagram(res: ServerResponse, { title, lang }: Doc['meta'], key: string, access: Access, url: string) {
  editor ??= readFileSync(new URL('live/index.html', import.meta.url), 'utf8')
  const name = escape(title || 'chatdraw')
  const page = editor
    .replace('<html', () => `<html data-access="${access}"`)
    .replace(/<title>.*?<\/title>/, () => `<title>${name}</title>\n${card(name, words[lang].drawn, url)}`)
    .replace('<body>', () => `<body><noscript><img src="/d/${key}/picture.svg" alt="${name}"></noscript>`)
  res.writeHead(200, HTML).end(page)
}
