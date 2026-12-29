import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fauxAssistantMessage } from '@earendil-works/pi-ai'
import { box, draws, nodes, planned, start, type Browser } from './harness.ts'

const { faux, browser, model } = await start()

const outline = { groups: [], boxes: ['a in service', 'b in service'], arrows: ['a > b'] }
/** The places a box had, in the order they were seen */
const places = (b: Browser, id: string) =>
  b.state.seen.flatMap((m) => (m.type === 'change' ? m.patches.flatMap((p) => ((p.op === 'put' || p.op === 'merge') && p.id === id && 'x' in p.value ? [p.value.x] : [])) : []))

test('draws each box in its planned place as the AI writes, marks what matters last, and removes only the unfinished part on failure', { timeout: 8000 }, async () => {
  const me = browser('live', 'user-ffff')
  await me.until(() => me.state.doc)
  me.send({ type: 'submit', txId: 't', commands: [{ type: 'set_template', template: 'web-service' }] })

  let calls = 0
  faux.setResponses([
    planned(outline, { ...box('a'), emphasis: true }, box('b'), { type: 'connect', from: 'a', to: 'b' }, { type: 'connect', from: 'a', to: 'nope' }),
    () => (calls++, draws(box('a'), box('b'), box('c'), { type: 'connect', from: 'a', to: 'b' })),
    fauxAssistantMessage('End'),
  ])
  me.send({ type: 'chat', text: 'Draw it', model })
  await me.until(() => nodes(me).length) // Two boxes may arrive together on a busy computer.
  assert.equal(calls, 0) // It is already visible before the first call ends.
  assert.equal(me.state.doc!.nodes['a']!.emphasis, undefined)
  const item = me.state.chat.at(-1)
  assert.ok(item?.role === 'tool' && item.frame)
  me.send({ type: 'submit', txId: 'h', commands: [{ type: 'add_node', id: 'mine', label: 'M', x: 900, y: 900 }] })
  await me.until(() => !me.state.busy && me.state.chat.at(-1)?.role === 'assistant')

  assert.deepEqual(
    me.state.chat.flatMap((i) => (i.role === 'tool' ? [[i.state, i.steps?.map((s) => s.text)]] : [])),
    [
      ['failed', ['A', 'B', 'A → B']],
      ['done', ['A', 'B', 'C', 'A → B']],
    ],
  )
  assert.deepEqual(nodes(me).sort(), ['a', 'b', 'c', 'mine'])
  me.send({ type: 'undo' }) // Most recent first: the whole request of the AI
  await me.until(() => nodes(me).length === 1)
  assert.deepEqual(nodes(me), ['mine'])
  me.ws.close()
})

test('without an outline that fits, the drawing appears at once when it is complete', { timeout: 8000 }, async () => {
  for (const [i, plan] of [
    { groups: [], boxes: [], arrows: [] },
    { groups: [], boxes: ['a in nowhere'], arrows: [] },
    { groups: [], boxes: ['???'], arrows: [] },
  ].entries()) {
    const me = browser(`whole${i}`, 'user-ffff')
    await me.until(() => me.state.doc)
    me.send({ type: 'submit', txId: 't', commands: [{ type: 'set_template', template: 'web-service' }] })
    faux.setResponses([planned(plan, box('a'), box('b'), { type: 'connect', from: 'a', to: 'b' }), fauxAssistantMessage('End')])
    me.send({ type: 'chat', text: 'Draw it', model })
    await me.until(() => !me.state.busy && me.state.chat.at(-1)?.role === 'assistant')
    assert.deepEqual(nodes(me).sort(), ['a', 'b'])
    assert.equal(places(me, 'a').length, 1)
    me.ws.close()
  }
})
