import assert from 'node:assert/strict'
import { test } from 'node:test'
import { withLogos } from '../.vitepress/logos.ts'

const logos = (text: string) => [...withLogos(text).matchAll(/alt="">([^<]+)</g)].map(([, name]) => name)

test('a known name gets its logo once in a paragraph, also before Korean and Chinese', () => {
  assert.deepEqual(logos('Claude Code나 Codex를 쓰거나, Codex 대신 GitHub에서'), ['Claude Code', 'Codex', 'GitHub'])
  assert.deepEqual(logos('连接Codex或Grok'), ['Codex', 'Grok'])
})

test('a part of another word or address is not a name', () => {
  assert.deepEqual(logos('pi-ai, copies, node.js, npmjs, github.com'), [])
})

test('a black logo can be seen on a dark page, and a colored one keeps its colors', () => {
  assert.match(withLogos('GitHub'), /inline-logo gray/)
  assert.doesNotMatch(withLogos('Claude'), /inline-logo gray/)
})
