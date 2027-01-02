import { defineConfig } from 'vite-plus'

/** The editor for the hosted server, which writes into the page what the link allows. See shared/access.ts. */
export default defineConfig({
  root: import.meta.dirname,
  base: '/live/',
  build: {
    outDir: '../server/dist/live',
    emptyOutDir: true,
    // The page may not use fonts written into the CSS.
    assetsInlineLimit: 0,
    rollupOptions: { input: 'index.html' },
  },
})
