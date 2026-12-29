import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

test('few choices show at once', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const part = (from: string, to: string) => page.slice(page.indexOf(from), page.indexOf(to, page.indexOf(from)))
  const [toolbar, more] = [part('<nav', '</nav>'), part('<div id="add"', '</div>')]
  // If one of these fails, put things together or behind a search instead of raising the number.
  const count = (html: string) => html.split('<button').length - 1
  assert.ok(count(toolbar) <= 12, 'too many buttons in the toolbar')
  assert.ok(count(more) <= 5, 'too many choices in the + list')
})

test('a button with words that stands alone looks like a button before the pointer is over it', () => {
  // In menus the words are in a <span>, and the frame around the menu shows what they are. #tools-open has a style of its own.
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const plain = [...page.matchAll(/<button\b[^>]*\sdata-t="[^>]*>/g)].map(([tag]) => tag).filter((tag) => !/class="(primary|secondary)"|id="tools-open"/.test(tag))
  assert.deepEqual(plain, [], 'Add class="primary" or class="secondary"')
})
