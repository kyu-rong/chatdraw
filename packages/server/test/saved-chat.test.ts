import assert from 'node:assert/strict'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { fauxAssistantMessage, fauxToolCall } from '@earendil-works/pi-ai'
import { box, draws, settled, start } from './harness.ts'

const picture = 'data:image/jpeg;base64,/9j/4AAQ'

test('after a restart the conversation is still there, and the AI remembers it', { timeout: 10_000 }, async () => {
  const first = await start()
  const { dir, model } = first
  const chats = join(dir, '.chats')
  const me = first.browser('tea', 'user-aaaa')
  await me.until(() => me.state.doc)
  const frame = { template: 'web-service', language: 'en' }
  let instructions = 0
  first.faux.setResponses([
    (context) => {
      instructions = context.messages.filter((m) => m.role === 'system').length
      return fauxAssistantMessage([fauxToolCall('edit_diagram', { start: frame, changes: [box('kettle')], reply: 'Drew the kettle.' })], { stopReason: 'toolUse' })
    },
  ])
  me.send({ type: 'chat', text: 'Draw my tea kitchen', images: [picture], model })
  await settled(me, 3)
  await first.server.close()
  assert.doesNotMatch(await readFile(join(dir, 'tea.chatdraw.json'), 'utf8'), /tea kitchen/, 'sending the drawing does not send the conversation')
  assert.equal(await readFile(join(chats, '.gitignore'), 'utf8'), '*\n')

  // A new tab gets a new id, but it is the same conversation.
  const second = await start(dir)
  const again = second.browser('tea', 'user-bbbb')
  await again.until(() => again.state.chat.length)
  assert.deepEqual(again.state.chat, me.state.chat)
  let seen = ''
  let asked: string[] = []
  second.faux.setResponses([
    (context) => {
      seen = JSON.stringify(context.messages)
      asked = context.messages.filter((m) => m.role === 'user').map((m) => JSON.stringify(m))
      return draws(box('cup'))
    },
    fauxAssistantMessage('Added a cup.'),
  ])
  again.send({ type: 'chat', text: 'Add a cup', model })
  await settled(again, 6)
  for (const known of ['Draw my tea kitchen', 'Drew the kettle.', '/9j/4AAQ', 'Add a cup']) assert.ok(seen.includes(known), known)
  assert.deepEqual(
    asked.map((m) => m.includes('<diagram>')),
    [false, true],
    'only the diagram as it is now is sent',
  )
  assert.equal(seen.match(/"role":"system"/g)?.length, instructions, 'the instructions are not repeated')
  again.send({ type: 'undo' })
  await again.until(() => !again.state.doc!.nodes['cup'])
  assert.ok(again.state.doc!.nodes['kettle'])

  // A new conversation also removes the saved one.
  again.send({ type: 'chat_reset' })
  await again.until(() => !again.state.chat.length)
  await second.server.close()
  assert.deepEqual(await readdir(chats), ['.gitignore'])
})

test('closing in the middle of an answer keeps the conversation usable', { timeout: 10_000 }, async () => {
  const first = await start()
  const { dir, model } = first
  const me = first.browser('coffee', 'user-aaaa')
  await me.until(() => me.state.doc)
  first.faux.setResponses([() => new Promise(() => {})])
  me.send({ type: 'chat', text: 'Draw a coffee bar', model })
  await me.until(() => me.state.busy && me.state.chat.length)
  await first.server.close()

  const second = await start(dir)
  const again = second.browser('coffee', 'user-bbbb')
  await again.until(() => again.state.chat.length)
  assert.equal(again.state.busy, false)
  second.faux.setResponses([fauxAssistantMessage('Here I am.')])
  const before = again.state.chat.length
  again.send({ type: 'chat', text: 'Are you there?', model })
  await settled(again, before + 2)
  assert.deepEqual(again.state.chat.at(-1), { role: 'assistant', text: 'Here I am.' })
  again.ws.close()
})

test('a conversation that cannot be read is set aside, and the drawing still opens', { timeout: 10_000 }, async (t) => {
  const { dir, browser, faux, model } = await start()
  const me = browser('juice', 'user-aaaa')
  await me.until(() => me.state.doc)
  faux.setResponses([fauxAssistantMessage('Hi')])
  me.send({ type: 'chat', text: 'Hello', model })
  await settled(me, 2)
  t.mock.method(console, 'error', () => {})
  await writeFile(join(dir, '.chats', 'soda.json'), '{"items":')
  const other = browser('soda', 'user-aaaa')
  await other.until(() => other.state.doc && other.state.seen.some((m) => m.type === 'chat'))
  assert.deepEqual(other.state.chat, [])
  assert.equal(await readFile(join(dir, '.chats', 'soda.json.broken'), 'utf8'), '{"items":')
  for (const b of [me, other]) b.ws.close()
})
