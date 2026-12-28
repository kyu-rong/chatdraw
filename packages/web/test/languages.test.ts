import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

/** The same in every language: names of products and file types, the Star button of GitHub, and examples of what to type */
const NAMES = ['chatdraw', 'Claude Code', 'Codex', 'Star', 'PNG', 'SVG', 'https://', 'redis, aws s3, user']

test('words in index.html come from i18n.ts, in every language', () => {
  // The rule in lint.mjs does the same for code, but it does not read HTML.
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->|<(script|style)[\s\S]*?<\/\1>/g, '')
  const words = [...page.matchAll(/>([^<>]+)<|\s(?:placeholder|title|aria-label|alt)="([^"]+)"/g)].map((m) => (m[1] ?? m[2])!.trim())
  assert.deepEqual(
    words.filter((text) => /\p{L}{2,}/u.test(text) && !NAMES.includes(text)),
    [],
    'Use data-t, data-t-label or data-t-placeholder',
  )
})
