import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { IconLibrary } from '@any-draw/icons'
import { createAi } from './ai/ai.ts'
import { startServer } from './http/http.ts'

const home = join(homedir(), '.any-draw')
const server = await startServer({
  dir: resolve('diagrams'),
  webRoot: join(import.meta.dirname, '../../web/dist'),
  ai: createAi(join(home, 'credentials.json')),
  icons: new IconLibrary(join(home, 'icons')),
  port: Number(process.env['PORT'] ?? 4747),
})

console.log(`any-draw  ${server.origin}
Connect Claude Code: claude mcp add --transport http any-draw ${server.origin}/mcp`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void server.close().then(() => process.exit(0)))
