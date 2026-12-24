import { defineConfig } from 'vite-plus'

/** 화면이 둘이다. home.html은 그림 목록, index.html은 편집기이다. */
export default defineConfig({ build: { rollupOptions: { input: ['home.html', 'index.html'].map((file) => new URL(file, import.meta.url).pathname) } } })
