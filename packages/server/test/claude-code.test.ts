import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Effort } from '@chatdraw/core'
import { start } from './harness.ts'

const { browser } = await start()

test('Claude Code draws like any other provider, and chatdraw runs the tools', { timeout: 8000 }, async () => {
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
  assert.deepEqual(await ask('Draw it'), { role: 'assistant', text: '{"effort":"low","tools":4,"remembers":false,"nodes":[1,2]}' })
  assert.deepEqual(Object.keys(me.state.doc!.nodes), ['api', 'db'])
  // Waits for a frame that arrives in pieces after the changes, and then uses it.
  assert.deepEqual([me.state.doc!.meta.template, me.state.doc!.meta.title], ['cloud', 'Late title'])
  me.send({ type: 'undo' })
  await me.until(() => !Object.keys(me.state.doc!.nodes).length)

  assert.deepEqual(await ask('Draw it again', 'max'), { role: 'assistant', text: '{"effort":"max","tools":4,"remembers":true,"nodes":[1,2]}' })

  // Earlier pictures are sent again, with a mark in the text where each one belongs.
  for (const [i, data] of ['QUJD', 'REVG'].entries()) {
    me.send({ type: 'chat', text: 'Draw this', model, images: [`data:image/jpeg;base64,${data}`] })
    await me.until(() => me.state.busy)
    await me.until(() => !me.state.busy)
    const { pictures, marked } = JSON.parse((me.state.chat.at(-1) as { text: string }).text)
    assert.deepEqual(pictures, ['QUJD', 'REVG'].slice(0, i + 1))
    assert.deepEqual(marked, ['[picture 1]', '[picture 2]'].slice(0, i + 1))
  }
  assert.deepEqual(
    me.state.chat.findLast((i) => i.role === 'user'),
    { role: 'user', text: 'Draw this', images: ['data:image/jpeg;base64,REVG'] },
  )
  me.ws.close()
})
