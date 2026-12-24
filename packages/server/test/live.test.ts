import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fauxAssistantMessage } from '@earendil-works/pi-ai'
import { box, draws, nodes, start } from './harness.ts'

const { faux, browser, model } = await start()

test('AI가 쓰는 대로 하나씩 그리고, 실패하면 그리던 것만 지운다', { timeout: 8000 }, async () => {
  const me = browser('live', 'user-ffff')
  await me.until(() => me.state.doc)
  me.send({ type: 'submit', txId: 't', commands: [{ type: 'set_template', template: 'web-service' }] })

  let calls = 0
  faux.setResponses([
    draws(box('a'), box('b'), { type: 'connect', from: 'a', to: 'b' }, { type: 'connect', from: 'a', to: 'nope' }),
    () => (calls++, draws(box('a'), box('b'), box('c'), { type: 'connect', from: 'a', to: 'b' })),
    fauxAssistantMessage('끝'),
  ])
  me.send({ type: 'chat', text: '그려줘', model })
  await me.until(() => nodes(me).length === 1)
  assert.equal(calls, 0) // 첫 호출이 끝나기 전에 이미 보인다.
  me.send({ type: 'submit', txId: 'h', commands: [{ type: 'draw_node', id: 'mine', label: 'M', x: 900, y: 900 }] })
  await me.until(() => !me.state.busy && me.state.chat.at(-1)?.role === 'assistant')

  assert.deepEqual(
    me.state.chat.flatMap((i) => (i.role === 'tool' ? [[i.state, i.steps?.map((s) => s.text)]] : [])),
    [
      ['failed', ['A', 'B', 'A → B']],
      ['done', ['A', 'B', 'C', 'A → B']],
    ],
  )
  assert.deepEqual(nodes(me).sort(), ['a', 'b', 'c', 'mine'])
  me.send({ type: 'undo' }) // 가장 최근 것부터: AI의 요청 전체
  await me.until(() => nodes(me).length === 1)
  assert.deepEqual(nodes(me), ['mine'])
  me.ws.close()
})
