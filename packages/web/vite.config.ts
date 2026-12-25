import { spawn } from 'node:child_process'
import { defineConfig, type Plugin } from 'vite-plus'

const at = (path: string) => new URL(path, import.meta.url).pathname

// 개발할 때는 Vite가 화면을 맡고, 나머지 주소는 바로 옆 포트의 any-draw 서버로 넘긴다.
const port = Number(process.env['PORT'] ?? 4747)

/** 서버 코드가 바뀌면 서버만 다시 켠다. 화면은 끊긴 연결을 스스로 다시 잇는다. */
const backend: Plugin = {
  name: 'any-draw-server',
  apply: 'serve',
  configureServer(vite) {
    const env = { ...process.env, PORT: String(port + 1), ANY_DRAW_ORIGIN: `http://localhost:${port}` }
    const server = spawn(process.execPath, ['--watch', '--watch-preserve-output', at('../cli/src/main.ts'), at('../../diagrams'), '--no-open'], { stdio: 'inherit', env })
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

/** 화면이 둘이다. home.html은 그림 목록, index.html은 편집기이다. 결과는 함께 배포할 cli에 둔다. */
export default defineConfig({
  plugins: [backend],
  server: { port, strictPort: true, proxy: { '^/(api|icons|thumbs|ws|mcp|new)(/|\\?|$)': { target: `http://localhost:${port + 1}`, ws: true } } },
  build: { outDir: at('../cli/web'), emptyOutDir: true, rollupOptions: { input: ['home.html', 'index.html'].map(at) } },
})
