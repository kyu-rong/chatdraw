import { readFileSync } from 'node:fs'
import type { ServerResponse } from 'node:http'
import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common'
import { pickLang, type Lang } from '@chatdraw/core'
import { PUBLIC_URL } from '../../../common/config.ts'
import { HTML, escape } from '../../diagram/page/page.ts'
import type { Request } from '../../diagram/limit/who.ts'
import { appIds, homeWords, questions, type AppId } from '../page/home.words.ts'

const LANGUAGES: Record<Lang, string> = { en: 'English', ko: '한국어', zh: '中文' }
/** Written by vite.hosted.config.ts of apps/web */
const built = (file: string) => readFileSync(new URL(`live/${file}`, import.meta.url), 'utf8')

const NAMES: Record<AppId, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  chatgpt: 'ChatGPT',
  cursor: 'Cursor',
  grok: 'Grok',
  antigravity: 'Antigravity',
  claude: 'Claude',
  vscode: 'VS Code',
}
const LOGOS: Record<AppId, string> = { 'claude-code': 'claude', codex: 'codex', chatgpt: 'chatgpt', cursor: 'cursor', grok: 'grok', antigravity: 'antigravity', claude: 'claude', vscode: 'vscode' }
const WHERE = { 'claude-code': 'terminal', codex: 'terminal', chatgpt: 'web', cursor: 'editor', grok: 'terminal', antigravity: 'app', claude: 'app', vscode: 'editor' } as const

/** Google Analytics, when GA_ID is set. Only this page may talk to it: https://developers.google.com/tag-platform/security/guides/csp */
const GA_ID = /^G-[A-Z0-9]+$/.exec(process.env['GA_ID'] ?? '')?.[0]
const GOOGLE = 'https://www.googletagmanager.com https://*.google-analytics.com'
const POLICY = HTML['content-security-policy']
const policy = GA_ID
  ? POLICY.replace("script-src 'self'", '$& https://www.googletagmanager.com').replace("img-src 'self'", `$& ${GOOGLE}`).replace("connect-src 'self'", `$& ${GOOGLE} https://*.google.com`)
  : POLICY

/** What to copy for each app: first the short way, then each {code} of its help */
const connecting = (url: string): Record<AppId, string[]> => {
  const toml = `[mcp_servers.chatdraw]\nurl = "${url}"`
  const json = (server: object) => JSON.stringify({ mcpServers: { chatdraw: server } }, null, 2)
  return {
    'claude-code': [`claude mcp add --scope user --transport http chatdraw ${url}`, `"chatdraw": { "type": "http", "url": "${url}" }`],
    codex: [`codex mcp add chatdraw --url ${url}`, toml],
    chatgpt: [url, url],
    cursor: [`{ "mcpServers": { "chatdraw": { "url": "${url}" } } }`, json({ url })],
    grok: [`grok mcp add chatdraw ${url}`, toml],
    antigravity: [url, url, json({ serverUrl: url })],
    claude: [url, url],
    vscode: [url, url],
  }
}
const image = (name: string) => `<img src="/live/i/${name}.svg" alt="">`
/** The script of the page shows the keys of the computer it runs on. */
const keys = '<kbd data-windows="Ctrl V" data-linux="Ctrl Shift V">⌘ V</kbd> <kbd>Enter</kbd>'
const dots = '<span class="dots"><i></i><i></i><i></i></span>'
const written = (text: string) =>
  escape(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')

/** The first page: how to connect an AI. */
@Controller()
export class HomeController {
  private readonly url: string
  private readonly pages = new Map<Lang, string>()
  constructor(@Inject(PUBLIC_URL) url: string) {
    this.url = url
  }

  @Get()
  show(@Query('lang') asked: unknown, @Req() req: Request, @Res() res: ServerResponse) {
    const accepted = (req.headers['accept-language'] ?? '').split(',').map((tag) => tag.trim())
    const lang = pickLang(typeof asked === 'string' ? [asked, ...accepted] : accepted)
    if (!this.pages.has(lang)) this.pages.set(lang, this.page(lang))
    // Unlike a diagram, this page may be found.
    const { 'x-robots-tag': _, ...headers } = HTML
    res.writeHead(200, { ...headers, 'content-security-policy': policy, 'cache-control': 'no-cache', vary: 'accept-language' }).end(this.pages.get(lang))
  }

  private page(lang: Lang) {
    const words = homeWords[lang]
    const codes = connecting(`${this.url}/mcp`)
    const names = { ...NAMES, claude: words.claudeApp }
    const copied = (code: string, kind: string) => `<span class="${kind}"><code>${escape(code)}</code><button type="button" hidden>${escape(words.copy)}</button></span>`
    const panel = (id: AppId) => {
      const [code, ...more] = codes[id]
      const steps = [...words.help[id], words.onlyText].map((step) => `<li>${written(step).replace('{code}', () => copied(more.shift()!, 'block'))}</li>`)
      const command = WHERE[id] === 'terminal'
      const main = command ? `<div class="shell"><p>${dots}<span>${escape(words.terminal)}</span></p>${copied(code!, 'main')}</div>` : copied(code!, 'main')
      return `<div>${main}<p>${command ? escape(words.once).replace('{keys}', keys) : escape(words.note[id as keyof typeof words.note])}</p>
<details><summary>${escape(words.fix)}</summary><ol>${steps.join('')}</ol></details></div>`
    }
    const html: Record<string, string> = {
      url: this.url,
      lang,
      docs: `https://kyu-rong.github.io/chatdraw/${lang === 'en' ? '' : `${lang}/`}`,
      title: escape(words.title).replace('\n', '<br>'),
      apps: appIds
        .map(
          (id, i) =>
            `<input type="radio" name="app" id="${id}" value="${id}"${i ? '' : ' checked'}><label for="${id}">${image(LOGOS[id])}<span>${escape(names[id])}</span><small>${escape(words[WHERE[id]])}</small></label>${panel(id)}`,
        )
        .join('\n'),
      questions: questions
        .map((id, i) => `<input type="radio" name="question" id="ask-${id}" value="${id}"${i ? '' : ' checked'}><label for="ask-${id}"><i>${image(`k-${id}`)}</i>${escape(words.kinds[id])}</label>`)
        .join(''),
      // The script reads it. A browser does not run a block of this type.
      forScript: JSON.stringify({ ga: GA_ID, asks: words.asks, kinds: words.kinds, done: words.done, editing: words.editing, copied: words.copied, copyFailed: words.copyFailed }).replaceAll(
        '<',
        '\\u003c',
      ),
      languages: Object.entries(LANGUAGES)
        .map(([code, name]) => `<a href="/?lang=${code}" lang="${code}"${code === lang ? ' aria-current="true"' : ''}>${name}</a>`)
        .join(''),
    }
    return built('welcome.html').replace(/\{\{(\w+)\}\}/g, (_, name: string) => html[name] ?? escape(String(words[name as keyof typeof words])))
  }
}
