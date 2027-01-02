import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import type { ClientMessage, Command } from '../../../packages/core/src/index.ts'
import { IconLibrary } from '../../../packages/icons/src/index.ts'
import { createAi, startServer } from '../../../packages/npx-server/src/index.ts'

type Pt = readonly [x: number, y: number]
const mac = process.platform === 'darwin'
const held = { Alt: 1, Control: 2, Meta: 4, Shift: 8 }

const chrome = [
  process.env['CHROME'],
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((path) => path && existsSync(path))
/** Without Chrome the check is skipped on a computer, but never in CI. */
export const skip = !chrome && !process.env['CI'] && 'Chrome is not installed'

/** Opens the real app in a browser without a window. A person in it can do only what people can: use a pointer and a keyboard, and look. */
export async function openApp() {
  assert.ok(chrome, 'Chrome is not installed')
  const dir = mkdtempSync(join(tmpdir(), 'chatdraw-hands-'))
  const root = join(import.meta.dirname, '../../..')
  // `pnpm verify` builds the app at the same time. This build has a folder of its own, so it does not have to wait for that one.
  execFileSync(join(root, 'node_modules/.bin/vp'), ['build', 'apps/web', '--outDir', join(dir, 'web'), '--logLevel', 'error', '--bypass-lock'], {
    cwd: root,
    stdio: 'pipe',
    shell: process.platform === 'win32',
  })
  const fake = (name: string) => join(root, 'packages/npx-server/test', name)
  const ai = createAi(join(dir, 'keys', 'credentials.json'), fake('fake-claude.mjs'), fake('fake-codex.mjs'))
  const server = await startServer({ dir: join(dir, 'diagrams'), webRoot: join(dir, 'web'), port: 0, ai, icons: new IconLibrary(join(dir, 'icons')) })
  const browser = spawn(
    chrome,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${join(dir, 'chrome')}`,
      '--window-size=1400,900',
      '--no-first-run',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--no-sandbox',
      'about:blank',
    ],
    {
      stdio: 'ignore',
    },
  )
  const portFile = join(dir, 'chrome', 'DevToolsActivePort')
  while (!existsSync(portFile) || !(await readFile(portFile, 'utf8')).includes('\n')) await sleep(50)
  const [port, path] = (await readFile(portFile, 'utf8')).split('\n')
  const control = await connect(`ws://127.0.0.1:${port}${path}`, () => {})
  return {
    /** A new person with a browser of their own */
    async person() {
      const { browserContextId } = await control('Target.createBrowserContext')
      const { targetId } = await control('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true, width: 1400, height: 900 })
      return personAt(server.origin, `ws://127.0.0.1:${port}/devtools/page/${targetId}`)
    },
    async close() {
      browser.kill()
      await server.close()
    },
  }
}

/** Sends commands to the browser, and passes on what it reports by itself. */
async function connect(url: string, heard: (method: string, params: any) => void) {
  const ws = new WebSocket(url)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve)
    ws.addEventListener('error', () => reject(new Error(`Cannot connect to ${url}`)))
  })
  let last = 0
  const waiting = new Map<number, (m: { result?: unknown; error?: { message: string } }) => void>()
  ws.addEventListener('message', ({ data }) => {
    const m = JSON.parse(String(data)) as { id?: number; method: string; params: any; result?: unknown; error?: { message: string } }
    if (m.id) waiting.get(m.id)?.(m)
    else heard(m.method, m.params)
  })
  return async <T = any>(method: string, params: object = {}): Promise<T> => {
    const id = ++last
    ws.send(JSON.stringify({ id, method, params }))
    const m = await new Promise<{ result?: unknown; error?: { message: string } }>((resolve) => waiting.set(id, resolve))
    waiting.delete(id)
    if (m.error) throw new Error(`${method}: ${m.error.message}`)
    return m.result as T
  }
}

async function personAt(origin: string, url: string) {
  let sent: Command[][] = []
  const problems: string[] = []
  let asked: ((input: number) => void) | undefined
  const cdp = await connect(url, (method, params) => {
    if (method === 'Network.webSocketFrameSent') {
      const message = JSON.parse(params.response.payloadData) as ClientMessage
      if (message.type === 'submit') sent.push(message.commands)
    }
    if (method === 'Page.fileChooserOpened') asked?.(params.backendNodeId)
    if (method === 'Runtime.exceptionThrown') problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text)
    // The editor warns when it had to refuse its own command.
    if (method === 'Runtime.consoleAPICalled' && params.type === 'warning') problems.push(params.args.map((a: { description?: string; value?: string }) => a.description ?? a.value).join(' '))
  })
  const look = async <T>(code: string): Promise<T> => {
    const { result, exceptionDetails } = await cdp('Runtime.evaluate', { expression: code, returnByValue: true, awaitPromise: true })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description)
    return result.value as T
  }
  for (const domain of ['Page', 'Runtime', 'Network']) await cdp(`${domain}.enable`)
  // Several people work at once, and each page has to draw as if it were the one in front.
  await cdp('Emulation.setFocusEmulationEnabled', { enabled: true })
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false })
  /** Two frames, so that what was just done is drawn */
  const settle = () => look('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(0))))')
  const mouse = (type: string, [x, y]: Pt, more: object = {}) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...more })

  const person = {
    /** Goes to a new, empty diagram. */
    async start(name: string) {
      sent = []
      problems.length = 0
      await cdp('Page.navigate', { url: `${origin}/d/${name}` })
      const ready = `document.readyState === 'complete' && Boolean(document.querySelector('[data-structure]')) && !document.querySelector('#empty').hidden`
      for (const until = Date.now() + 10_000; !(await look<boolean>(ready).catch(() => false)); await sleep(20)) if (Date.now() > until) throw new Error('The app did not open')
      await settle()
    },
    /** Clicks something on the page. It has to be visible, with nothing on top. */
    async press(selector: string) {
      const spot = await look<Pt | string>(`(async () => {
        const all = [...document.querySelectorAll(${JSON.stringify(selector)})]
        for (let i = 0; i < 60; i++) {
          for (const e of all.length ? all : document.querySelectorAll(${JSON.stringify(selector)})) {
            e.scrollIntoView({ block: 'nearest' })
            const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, top = document.elementFromPoint(x, y)
            if (b.width && !e.disabled && top && (e.contains(top) || top.contains(e))) return [x, y]
          }
          await new Promise(requestAnimationFrame)
        }
        return all.length ? 'is hidden, disabled or covered' : 'is not on the page'
      })()`)
      if (typeof spot === 'string') throw new Error(`${selector} ${spot}`)
      await person.click(spot)
    },
    /** Clicks a button that asks for a file, and picks one. */
    async choose(selector: string, file: string) {
      await cdp('Page.setInterceptFileChooserDialog', { enabled: true })
      const input = new Promise<number>((resolve) => (asked = resolve))
      await person.press(selector)
      const backendNodeId = await Promise.race([input, sleep(3000)])
      if (!backendNodeId) throw new Error(`${selector} did not ask for a file`)
      await cdp('DOM.setFileInputFiles', { files: [file], backendNodeId })
    },
    /** Changes the language of the app. */
    async language(name: string) {
      await person.press('#language-open')
      await person.press(`#language button:nth-child(${['en', 'ko', 'zh'].indexOf(name) + 1})`)
    },
    async click(at: Pt, clickCount = 1, shift = false) {
      await mouse('mouseMoved', at)
      for (let i = 1; i <= clickCount; i++) for (const type of ['mousePressed', 'mouseReleased']) await mouse(type, at, { clickCount: i, modifiers: shift ? 8 : 0 })
      await settle()
    },
    async drag(from: Pt, to: Pt) {
      await mouse('mouseMoved', from)
      await mouse('mousePressed', from)
      for (const k of [0.3, 0.7, 1]) await mouse('mouseMoved', [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k], { buttons: 1 })
      await mouse('mouseReleased', to)
      await settle()
    },
    async type(text: string) {
      await sleep(30) // The input takes the focus a moment after it opens.
      await cdp('Input.insertText', { text })
      await settle()
    },
    /** Presses a key such as "Enter" or "Mod+Shift+G". */
    async key(keys: string) {
      const parts = keys.split('+').map((k) => (k === 'Mod' ? (mac ? 'Meta' : 'Control') : k))
      const key = parts.pop()!
      const modifiers = parts.reduce((sum, k) => sum + held[k as keyof typeof held], 0)
      const code = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key
      const windowsVirtualKeyCode = key.length === 1 ? key.toUpperCase().charCodeAt(0) : ({ Enter: 13, Escape: 27, Delete: 46 }[key] ?? 0)
      // Without the character, Enter would not send a form.
      const text = key === 'Enter' ? '\r' : undefined
      for (const type of [text ? 'keyDown' : 'rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key, code, modifiers, windowsVirtualKeyCode, ...(type === 'keyDown' && { text }) })
      await settle()
    },
    /** Everything sent since the start, one list for each change */
    get did() {
      return sent
    },
    problems,
    async picture(path: string) {
      const { data } = await cdp<{ data: string }>('Page.captureScreenshot')
      await (await import('node:fs/promises')).writeFile(path, Buffer.from(data, 'base64'))
    },
    look,
  }
  return person
}
export type Person = Awaited<ReturnType<typeof personAt>>
