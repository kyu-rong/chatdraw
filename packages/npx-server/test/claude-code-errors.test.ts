import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { start } from './harness.ts'

const { browser } = await start()

test('reports a failure of Claude Code, stops endless calls and leaves no process behind', { timeout: 8000 }, async () => {
  const me = browser('claude-code', 'user-aaaa')
  const model = 'claude-code/claude-opus-5-6'
  const ask = async (text: string) => {
    await me.until(() => !me.state.busy)
    me.send({ type: 'chat', text, model })
    await me.until(() => me.state.busy)
    await me.until(() => !me.state.busy)
    return me.state.chat.at(-1)!
  }
  await me.until(() => me.state.doc)
  assert.deepEqual(await ask('fail'), { role: 'error', code: 'provider', text: 'usage limit reached', from: 'claude-code' })
  assert.deepEqual(await ask('loop'), { role: 'error', code: 'limit' })
  await new Promise((r) => setTimeout(r, 200))
  const running = spawnSync('ps', ['-axo', 'ppid,command'], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter((line) => line.trim().startsWith(`${process.pid} `) && line.includes('fake-claude.mjs'))
  assert.deepEqual(running, [])
  me.ws.close()
})
