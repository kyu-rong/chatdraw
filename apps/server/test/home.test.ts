import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { langs } from '@chatdraw/core'
import { appIds, homeWords, questions } from '../src/modules/api/home/page/home.words.ts'

const web = (file: string) => new URL(`../../web/${file}`, import.meta.url)

test('the first page has every word, drawing and photo in each language', () => {
  const made = ['lang', 'url', 'docs', 'apps', 'questions', 'forScript', 'languages']
  const used = [...readFileSync(web('welcome.html'), 'utf8').matchAll(/\{\{(\w+)\}\}/g)].map(([, name]) => name!)
  assert.ok(used.length > 10)
  for (const lang of langs) {
    for (const name of used) assert.ok(made.includes(name) || name in homeWords[lang], `${lang} has no ${name}`)
    for (const id of questions) for (const end of ['.svg', '-wide.png', '-narrow.png']) assert.ok(existsSync(web(`src/welcome/examples/${id}-${lang}${end}`)))
    // Each {code} is filled with a text to copy, so every language needs as many as English has.
    for (const id of appIds) assert.equal(homeWords[lang].help[id].join('').split('{code}').length, homeWords.en.help[id].join('').split('{code}').length, `${lang} ${id}`)
  }
})

test('the logo is where browsers and AI apps look for it', () => {
  for (const file of ['logo.png', 'favicon.ico', 'apple-touch-icon.png']) assert.ok(existsSync(web(`hosted/root/${file}`)), file)
})
