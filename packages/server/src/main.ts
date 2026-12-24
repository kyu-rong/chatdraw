import { join, resolve } from 'node:path'
import { startServer } from './http.ts'

const server = await startServer({
  dir: resolve('diagrams'),
  webRoot: join(import.meta.dirname, '../../web/dist'),
  port: Number(process.env['PORT'] ?? 4747),
})

console.log(`any-draw  ${server.origin}
Connect Claude Code: claude mcp add --transport http any-draw ${server.origin}/mcp`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void server.close().then(() => process.exit(0)))
