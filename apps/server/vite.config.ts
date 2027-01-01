import { defineConfig } from 'vite-plus'

export default defineConfig({ pack: { entry: 'src/main.ts', fixedExtension: false, deps: { alwaysBundle: [/^@chatdraw\//] } } })
