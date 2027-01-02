import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fauxAssistantMessage } from '@earendil-works/pi-ai'
import { box, nodes, planned, start, toolItem } from './harness.ts'

const { faux, browser, model } = await start()

test('stopping midway keeps what was drawn, and undoing removes it and stops', { timeout: 8000 }, async () => {
  const many = Array.from({ length: 12 }, (_, i) => box(`n${i}`))
  for (const [room, how] of [
    ['live-stop', 'chat_stop'],
    ['live-undo', 'undo'],
  ] as const) {
    const me = browser(room, 'user-gggg')
    await me.until(() => me.state.doc)
    me.send({ type: 'submit', txId: 't', commands: [{ type: 'set_template', template: 'web-service' }] })
    faux.setResponses([planned({ groups: [], boxes: many.map((b) => `${b.id} in service`), arrows: [] }, ...many), fauxAssistantMessage('Must not draw again')])
    me.send({ type: 'chat', text: 'Draw it', model })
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
