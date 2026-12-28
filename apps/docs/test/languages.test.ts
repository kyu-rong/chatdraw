import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'

const root = new URL('../', import.meta.url)
const pages = (dir: URL) =>
  readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .toSorted()
/** What must be the same in every language: the order of headings, list items and table rows, the commands, and the names of the words on the first page */
const outline = (page: URL) => {
  const text = readFileSync(page, 'utf8')
  return {
    shape: text
      .split('\n')
      .map((line) => /^(#+|-|\d\.|\||```)/.exec(line)?.[0] ?? /^ *(\w+):/.exec(line)?.[1])
      .filter(Boolean),
    commands: text.match(/```bash[^]*?```/g),
  }
}

for (const lang of ['ko', 'zh'])
  test(`${lang} has every page, with the same parts and commands`, () => {
    const dir = new URL(`${lang}/`, root)
    assert.deepEqual(pages(dir), pages(root))
    for (const page of pages(root)) assert.deepEqual(outline(new URL(page, dir)), outline(new URL(page, root)), page)
  })
