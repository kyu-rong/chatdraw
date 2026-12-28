import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Page } from '@chatdraw/core'
import { webSearch } from '../src/ai/web-search.ts'
import { start } from './harness.ts'

const { browser } = await start()
const guide = { url: 'https://docs.example.com/widgets', title: 'Widget guide' }

test('the chat shows the pages it read and links the answer to them', { timeout: 8000 }, async () => {
  const me = browser('web', 'user-aaaa')
  const send = (text: string) => me.send({ type: 'chat', text, model: 'claude-code/claude-sonnet-5-6' })
  const settle = async () => {
    await me.until(() => me.state.busy)
    await me.until(() => !me.state.busy)
  }
  await me.until(() => me.state.doc)
  send('look up: widgets')
  await settle()
  // Only pages that were really found: opened ones, and ones the findings point to.
  const pages = [guide, { url: 'https://example.com/prices', title: 'Prices' }]
  const [, search, answer] = me.state.chat
  assert.deepEqual(search, { role: 'tool', name: 'search_web', state: 'done', detail: 'widgets', pages })
  assert.ok(answer?.role === 'assistant' && answer.text.startsWith('Found: {"findings":"Every 15 minutes.'))
  assert.deepEqual(answer.sources, pages)

  // An answer from memory does not pass for one from the web.
  send('look up: nothing')
  await settle()
  const [failed, reply] = me.state.chat.slice(-2)
  assert.deepEqual(failed, { role: 'tool', name: 'search_web', state: 'failed', detail: 'nothing', pages: [] })
  assert.ok(reply?.role === 'assistant' && reply.text.startsWith('Failed: Nothing was found') && !reply.sources)

  send('look up: wait')
  await me.until(() => me.state.chat.some((i) => i.role === 'tool' && i.detail === 'wait'))
  me.send({ type: 'chat_stop' })
  await me.until(() => !me.state.busy)
  assert.equal(me.state.chat.findLast((i) => i.role === 'tool')?.state, 'stopped')
  await new Promise((r) => setTimeout(r, 200))
  const running = spawnSync('ps', ['-axo', 'ppid,command'], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter((line) => line.trim().startsWith(`${process.pid} `) && line.includes('fake-claude.mjs'))
  assert.deepEqual(running, [])
  me.ws.close()
})

test('Codex reads the web with its other tools and MCP servers off', { timeout: 5000 }, async () => {
  let pages: Page[] = []
  const [tool] = webSearch('codex', 'gpt-6-sol', join(import.meta.dirname, 'fake-codex.mjs'), (_id, now) => (pages = now))
  const { content } = await tool!.execute('id', { question: 'widgets' })
  assert.deepEqual(pages, [guide])
  assert.deepEqual(JSON.parse((content[0] as { text: string }).text), { findings: 'Every 15 minutes. {"mcp":{"notion":{"enabled":false}}}' })
})

test('only apps that can read the web offer it', () =>
  assert.deepEqual(
    webSearch('openai', 'gpt', undefined, () => {}),
    [],
  ))
