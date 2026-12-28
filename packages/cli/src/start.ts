import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { IconLibrary } from '@chatdraw/icons'
import { createAi, startServer } from '@chatdraw/server'
import { words } from './words.ts'

const { values, positionals } = parseArgs({ allowPositionals: true, options: { 'no-open': { type: 'boolean' } } })
const home = join(homedir(), '.chatdraw')
const port = Number(process.env['PORT'] ?? 4747)

function open(url: string) {
  if (values['no-open'] || !process.stdout.isTTY) return
  const [command, ...args] = process.platform === 'darwin' ? ['open'] : process.platform === 'win32' ? ['cmd', '/c', 'start', ''] : ['xdg-open']
  // If it cannot be opened, the address has already been printed.
  spawn(command!, [...args, url], { stdio: 'ignore', detached: true })
    .on('error', () => {})
    .unref()
}

/** If chatdraw is already running, open it instead of starting another one. */
const running = async (url: string) => {
  try {
    return Array.isArray(await (await fetch(`${url}/api/diagrams`, { signal: AbortSignal.timeout(2000) })).json())
  } catch {
    return false
  }
}

try {
  const server = await startServer({
    // Show the same diagrams no matter which folder it is started from.
    dir: resolve(positionals[0] ?? join(home, 'diagrams')),
    webRoot: join(import.meta.dirname, '../web'),
    ai: createAi(join(home, 'credentials.json')),
    icons: new IconLibrary(join(home, 'icons')),
    port,
    // During development Vite stands in front, so its address is the one to announce.
    origin: process.env['CHATDRAW_ORIGIN'],
  })
  console.log(`chatdraw  ${server.origin}
Connect Claude Code: claude mcp add --transport http chatdraw ${server.origin}/mcp
Connect Codex: codex mcp add chatdraw --url ${server.origin}/mcp`)
  open(server.origin)
  // SIGHUP arrives when the terminal window is closed.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(signal, () => void server.close().then(() => process.exit(0)))
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error
  const url = `http://localhost:${port}`
  if (await running(url)) {
    console.log(`chatdraw is already running  ${url}`)
    open(url)
  } else {
    console.error(words.portUsed(port, process.platform === 'win32' ? '$env:PORT=4848; npx chatdraw' : 'PORT=4848 npx chatdraw'))
    process.exitCode = 1
  }
}
