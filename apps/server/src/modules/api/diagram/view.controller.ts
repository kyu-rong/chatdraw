import type { ServerResponse } from 'node:http'
import { Controller, Get, Headers, Param, Res } from '@nestjs/common'
import { pickLang } from '@chatdraw/core'
import { ViewDiagramUseCase } from './view-diagram.usecase.ts'
import { words } from './words.ts'

/** The link is the only key, so it must not end up in a search engine, a cache or another website. */
const SECRET = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff' }

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

const page = (lang: string, title: string, body: string) => `<!doctype html>
<html lang="${lang}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${escape(title)}</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-content: center; font: 16px/1.5 system-ui, sans-serif; color: #1f1f1f; background: #fff }
  img { max-width: 100vw; max-height: 100vh }
  main { padding: 24px; max-width: 420px; word-break: keep-all; text-wrap: pretty }
  h1 { margin: 0 0 8px; font-size: 20px }
  p { margin: 0; color: #666 }
</style>
${body}
</html>`

@Controller('d')
export class ViewController {
  private readonly view: ViewDiagramUseCase
  constructor(view: ViewDiagramUseCase) {
    this.view = view
  }

  @Get(':key')
  async show(@Param('key') key: string, @Headers('accept-language') accepted: string | undefined, @Res() res: ServerResponse) {
    const found = await this.view.run(key)
    const lang = pickLang((accepted ?? '').split(',').map((tag) => tag.trim()))
    const { gone, goneWhy } = words[lang]
    const html = found
      ? page(lang, found.title, `<img src="/d/${encodeURIComponent(key)}/picture.svg" alt="${escape(found.title)}">`)
      : page(lang, gone, `<main><h1>${gone}</h1><p>${goneWhy}</p></main>`)
    res.writeHead(found ? 200 : 404, { ...SECRET, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'" }).end(html)
  }

  @Get(':key/picture.svg')
  async picture(@Param('key') key: string, @Res() res: ServerResponse) {
    const found = await this.view.run(key)
    if (!found) return res.writeHead(404, SECRET).end()
    // The words in it come from strangers. Even opened on its own, it can run nothing.
    return res.writeHead(200, { ...SECRET, 'content-type': 'image/svg+xml; charset=utf-8', 'content-security-policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'" }).end(found.svg)
  }
}
