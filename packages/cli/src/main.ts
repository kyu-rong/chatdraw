#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { IconLibrary } from '@any-draw/icons'
import { createAi, startServer } from '@any-draw/server'

const { values, positionals } = parseArgs({ allowPositionals: true, options: { 'no-open': { type: 'boolean' } } })
const home = join(homedir(), '.any-draw')
const port = Number(process.env['PORT'] ?? 4747)

function open(url: string) {
  if (values['no-open'] || !process.stdout.isTTY) return
  const [command, ...args] = process.platform === 'darwin' ? ['open'] : process.platform === 'win32' ? ['cmd', '/c', 'start', ''] : ['xdg-open']
  // 열지 못해도 주소는 이미 보여 주었다.
  spawn(command!, [...args, url], { stdio: 'ignore', detached: true })
    .on('error', () => {})
    .unref()
}

/** 이미 켜 둔 any-draw가 있으면 하나 더 켜지 않고 그것을 연다. */
const running = async (url: string) => {
  try {
    return Array.isArray(await (await fetch(`${url}/api/diagrams`, { signal: AbortSignal.timeout(2000) })).json())
  } catch {
    return false
  }
}

try {
  const server = await startServer({
    // 어느 폴더에서 켜도 같은 그림이 보이게 한다.
    dir: resolve(positionals[0] ?? join(home, 'diagrams')),
    webRoot: join(import.meta.dirname, '../web'),
    ai: createAi(join(home, 'credentials.json')),
    icons: new IconLibrary(join(home, 'icons')),
    port,
    // 개발할 때는 앞에 선 Vite의 주소를 알려야 한다.
    origin: process.env['ANY_DRAW_ORIGIN'],
  })
  console.log(`any-draw  ${server.origin}
Connect Claude Code: claude mcp add --transport http any-draw ${server.origin}/mcp`)
  open(server.origin)
  // SIGHUP은 터미널 창을 닫을 때 온다.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(signal, () => void server.close().then(() => process.exit(0)))
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error
  const url = `http://localhost:${port}`
  if (await running(url)) {
    console.log(`any-draw is already running  ${url}`)
    open(url)
  } else {
    console.error(`Port ${port} is used by another program. Choose another one: PORT=4848 npx any-draw`)
    process.exitCode = 1
  }
}
