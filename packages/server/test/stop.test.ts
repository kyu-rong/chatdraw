import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fauxAssistantMessage } from '@earendil-works/pi-ai'
import { box, draws, nodes, start, toolItem } from './harness.ts'

const { faux, browser, model } = await start()

test('그리는 도중 멈추면 그린 데까지 남고, 취소하면 지우고 멈춘다', { timeout: 8000 }, async () => {
  const many = Array.from({ length: 12 }, (_, i) => box(`n${i}`))
  for (const [room, how] of [
    ['live-stop', 'chat_stop'],
    ['live-undo', 'undo'],
  ] as const) {
    const me = browser(room, 'user-gggg')
    await me.until(() => me.state.doc)
    me.send({ type: 'submit', txId: 't', commands: [{ type: 'set_template', template: 'web-service' }] })
    faux.setResponses([draws(...many), fauxAssistantMessage('다시 그리면 안 된다')])
    me.send({ type: 'chat', text: '그려줘', model })
    await me.until(() => nodes(me).length >= 3)
    me.send({ type: how })
    await me.until(() => !me.state.busy)
    const left = nodes(me).length
    assert.ok(how === 'undo' ? left === 0 : left >= 3 && left < 12, `${how}: ${left}`)
    const item = toolItem(me)
    assert.equal(item?.role === 'tool' && item.state, 'stopped')
    if (how === 'chat_stop') {
      me.send({ type: 'undo' })
      await me.until(() => nodes(me).length === 0)
    }
    me.ws.close()
  }
})
