import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { start } from './harness.ts'

const { browser } = await start()

test('Claude Code가 실패하면 알리고, 끝없이 부르면 멈추고 프로그램을 남기지 않는다', { timeout: 8000 }, async () => {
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
  assert.deepEqual(await ask('실패'), { role: 'error', code: 'provider', text: 'usage limit reached' })
  assert.deepEqual(await ask('반복'), { role: 'error', code: 'limit' })
  await new Promise((r) => setTimeout(r, 200))
  const running = spawnSync('ps', ['-axo', 'ppid,command'], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter((line) => line.trim().startsWith(`${process.pid} `) && line.includes('fake-claude.mjs'))
  assert.deepEqual(running, [])
  me.ws.close()
})
