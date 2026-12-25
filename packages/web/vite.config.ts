import { defineConfig } from 'vite-plus'

const at = (path: string) => new URL(path, import.meta.url).pathname

/** 화면이 둘이다. home.html은 그림 목록, index.html은 편집기이다. 결과는 함께 배포할 cli에 둔다. */
export default defineConfig({ build: { outDir: at('../cli/web'), emptyOutDir: true, rollupOptions: { input: ['home.html', 'index.html'].map(at) } } })
