import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import type { Effort } from '@chatdraw/core'
import { start } from './harness.ts'

const { browser } = await start()

test('Codex draws with only the tools of chatdraw, reports failures and leaves no process behind', { timeout: 8000 }, async () => {
  const me = browser('codex', 'user-aaaa')
  const model = 'codex/gpt-6-sol'
  const send = async (text: string, effort?: Effort) => {
    await me.until(() => !me.state.busy)
    me.send({ type: 'chat', text, model, effort })
    await me.until(() => me.state.busy)
  }
  const ask = async (text: string, effort?: Effort) => {
    await send(text, effort)
    await me.until(() => !me.state.busy)
    return me.state.chat.at(-1)!
  }
  await me.until(() => me.state.doc)
  assert.deepEqual(await ask('Draw it', 'high'), { role: 'assistant', text: '{"effort":"high","tools":3,"others":{"notion":{"enabled":false}},"nodes":[1,2]}' })
  assert.deepEqual(Object.keys(me.state.doc!.nodes), ['api', 'db'])
  assert.equal(me.state.doc!.meta.title, 'By Codex')

  assert.deepEqual(await ask('fail'), { role: 'error', code: 'provider', text: "Codex: You've hit your usage limit." })
  await send('wait')
  await me.until(() => me.state.chat.at(-1)?.role === 'assistant')
  me.send({ type: 'chat_stop' })
  await me.until(() => !me.state.busy)

  await new Promise((r) => setTimeout(r, 200))
  const running = spawnSync('ps', ['-axo', 'ppid,command'], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter((line) => line.trim().startsWith(`${process.pid} `) && line.includes('fake-codex.mjs'))
  assert.deepEqual(running, [])
  me.ws.close()
})
