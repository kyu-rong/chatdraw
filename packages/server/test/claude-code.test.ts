import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Effort } from '@any-draw/core'
import { start } from './harness.ts'

const { browser } = await start()

test('Claude Code도 다른 제공사처럼 그리고, 도구는 any-draw가 실행한다', { timeout: 8000 }, async () => {
  const me = browser('claude-code', 'user-aaaa')
  const model = 'claude-code/claude-opus-5-6'
  const ask = async (text: string, effort?: Effort) => {
    await me.until(() => !me.state.busy)
    me.send({ type: 'chat', text, model, effort })
    await me.until(() => me.state.busy)
    await me.until(() => !me.state.busy)
    return me.state.chat.at(-1)!
  }
  await me.until(() => me.state.doc)
  assert.deepEqual(await ask('그려줘'), { role: 'assistant', text: '{"effort":"low","tools":4,"remembers":false,"nodes":[1,2]}' })
  assert.deepEqual(Object.keys(me.state.doc!.nodes), ['api', 'db'])
  me.send({ type: 'undo' })
  await me.until(() => !Object.keys(me.state.doc!.nodes).length)

  assert.deepEqual(await ask('또 그려줘', 'max'), { role: 'assistant', text: '{"effort":"max","tools":4,"remembers":true,"nodes":[1,2]}' })
  me.ws.close()
})
