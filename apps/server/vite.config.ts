import { defineConfig } from 'vite-plus'

export default defineConfig({
  pack: { entry: { main: 'src/main.ts', 'drawing.worker': 'src/modules/infra/drawing/drawing.worker.ts' }, fixedExtension: false, deps: { alwaysBundle: [/^@chatdraw\//] } },
})
