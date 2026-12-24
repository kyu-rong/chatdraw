import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { createAi } from './ai.ts'
import { startServer } from './http.ts'

const server = await startServer({
  dir: resolve('diagrams'),
  webRoot: join(import.meta.dirname, '../../web/dist'),
  ai: createAi(join(homedir(), '.any-draw', 'credentials.json')),
  port: Number(process.env['PORT'] ?? 4747),
})

console.log(`any-draw  ${server.origin}
Connect Claude Code: claude mcp add --transport http any-draw ${server.origin}/mcp`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void server.close().then(() => process.exit(0)))
