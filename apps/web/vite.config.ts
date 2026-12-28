import { spawn } from 'node:child_process'
import { defineConfig, type Plugin } from 'vite-plus'

const at = (path: string) => new URL(path, import.meta.url).pathname

// During development Vite serves the interface and passes other addresses to the chatdraw server on the next port.
const port = Number(process.env['PORT'] ?? 4747)

/** When server code changes, only the server restarts. The page reconnects by itself. */
const backend: Plugin = {
  name: 'chatdraw-server',
  apply: 'serve',
  configureServer(vite) {
    const env = { ...process.env, PORT: String(port + 1), CHATDRAW_ORIGIN: `http://localhost:${port}` }
    const server = spawn(process.execPath, ['--watch', '--watch-preserve-output', at('../../packages/cli/src/main.ts'), at('../../diagrams'), '--no-open'], { stdio: 'inherit', env })
    const stop = () => void server.kill()
    process.once('exit', stop)
    process.once('SIGINT', () => process.exit())
    vite.httpServer?.once('close', stop)
    vite.middlewares.use((req, _res, next) => {
      if (req.url === '/') req.url = '/home.html'
      next()
    })
  },
}

/** There are two pages: home.html is the diagram list and index.html is the editor. The result goes to cli, which ships it. */
export default defineConfig({
  plugins: [backend],
  server: { port, strictPort: true, proxy: { '^/(api|icons|thumbs|ws|mcp|new)(/|\\?|$)': { target: `http://localhost:${port + 1}`, ws: true } } },
  build: { outDir: at('../../packages/cli/web'), emptyOutDir: true, rollupOptions: { input: ['home.html', 'index.html'].map(at) } },
})
