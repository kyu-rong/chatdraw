import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { IconLibrary } from '@chatdraw/icons'
import { createAi, startServer } from '@chatdraw/npx-server'
import chatdraw from '../package.json' with { type: 'json' }
import { welcome } from './welcome.ts'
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

/** The version of the chatdraw that is already running, or undefined if something else uses the port. Up to 0.3.7 it did not tell its version, so that is empty. */
const running = async (url: string) => {
  const ask = (path: string) => fetch(url + path, { signal: AbortSignal.timeout(2000) })
  try {
    if (!Array.isArray(await (await ask('/api/diagrams')).json())) return
    const answer = await ask('/api/version')
    return answer.ok ? await answer.text() : ''
  } catch {
    return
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
    version: chatdraw.version,
    // During development Vite stands in front, so its address is the one to announce.
    origin: process.env['CHATDRAW_ORIGIN'],
  })
  console.log(welcome(server.origin))
  open(server.origin)
  // SIGHUP arrives when the terminal window is closed.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(signal, () => void server.close().then(() => process.exit(0)))
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error
  const url = `http://localhost:${port}`
  const version = await running(url)
  if (version === chatdraw.version) {
    // Open it instead of starting another one.
    console.log(welcome(url, true))
    open(url)
  } else if (version !== undefined) {
    // An update does not reach a program that is already running. It is not stopped from here, because someone may be drawing in it.
    console.error(words.otherVersion(version, chatdraw.version, url))
    process.exitCode = 1
  } else {
    console.error(words.portUsed(port, process.platform === 'win32' ? '$env:PORT=4848; npx chatdraw' : 'PORT=4848 npx chatdraw'))
    process.exitCode = 1
  }
}
