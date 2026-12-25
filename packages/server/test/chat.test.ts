import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { fauxAssistantMessage, fauxToolCall } from '@earendil-works/pi-ai'
import { MAX_TURNS } from '../src/index.ts'
import { settled, start } from './harness.ts'

const { dir, faux, browser, model } = await start()

test('내장 AI가 그리고, 요청 전체를 요청한 사람만 한 번에 취소한다', { timeout: 5000 }, async () => {
  const me = browser('chat', 'user-cccc')
  const peer = browser('chat', 'user-dddd')
  await me.until(() => me.state.doc)
  await peer.until(() => peer.state.doc)
  const before = me.state.doc
  let prompt = ''
  faux.setResponses([
    (context) => {
      prompt = JSON.stringify(context.messages)
      return fauxAssistantMessage(
        [fauxToolCall('edit_diagram', { start: { template: 'web-service', language: 'ko' }, diagram: 'other', changes: [{ type: 'add_node', id: 'web', label: 'Web', zone: 'client' }] })],
        { stopReason: 'toolUse' },
      )
    },
    fauxAssistantMessage([fauxToolCall('edit_diagram', { changes: [{ type: 'add_node', id: 'api', label: 'API' }] })], { stopReason: 'toolUse' }),
    fauxAssistantMessage([fauxToolCall('edit_diagram', { changes: [{ type: 'add_node', id: 'api', label: 'API', zone: 'service' }] })], { stopReason: 'toolUse' }),
    fauxAssistantMessage([fauxToolCall('edit_diagram', { changes: [{ type: 'add_node', id: 'db', label: 'DB', zone: 'data' }] })], { stopReason: 'toolUse' }),
    fauxAssistantMessage('API와 DB를 그렸습니다.'),
  ])
  me.send({ type: 'chat', text: '그려줘', model })
  await settled(me, 6)
  assert.match(prompt, /<diagram>/)
  assert.deepEqual(me.state.chat, [
    { role: 'user', text: '그려줘' },
    { role: 'tool', name: 'edit_diagram', state: 'done', steps: [{ type: 'add_node', id: 'web', text: 'Web' }] },
    { role: 'tool', name: 'edit_diagram', state: 'failed', steps: [] },
    { role: 'tool', name: 'edit_diagram', state: 'done', steps: [{ type: 'add_node', id: 'api', text: 'API' }] },
    { role: 'tool', name: 'edit_diagram', state: 'done', steps: [{ type: 'add_node', id: 'db', text: 'DB' }] },
    { role: 'assistant', text: 'API와 DB를 그렸습니다.' },
  ])
  assert.deepEqual(Object.keys(me.state.doc!.nodes), ['web', 'api', 'db'])
  assert.deepEqual(peer.state.chat, [])
  await assert.rejects(readFile(join(dir, 'other.anydraw.json')))

  peer.send({ type: 'undo' }) // 남이 부른 AI의 작업은 취소하지 못한다.
  peer.send({ type: 'submit', txId: 'p', commands: [{ type: 'draw_node', id: 'mine', label: 'M', x: 900, y: 900 }] })
  await me.until(() => me.state.doc!.nodes['mine'])
  assert.ok(me.state.doc!.nodes['api'])
  me.send({ type: 'undo' })
  await me.until(() => !me.state.doc!.nodes['api'])
  assert.deepEqual(me.state.doc!.meta, before!.meta)
  assert.deepEqual(Object.keys(me.state.doc!.nodes), ['mine'])

  // 새로고침해도 대화가 이어진다.
  const again = browser('chat', 'user-cccc')
  await again.until(() => again.state.chat.length)
  assert.deepEqual(again.state.chat, me.state.chat)
  for (const b of [me, peer, again]) b.ws.close()
})

test('틀, 그림, 답을 한 번에 받으면 AI를 다시 부르지 않는다', { timeout: 5000 }, async () => {
  const me = browser('once', 'user-ffff')
  await me.until(() => me.state.doc)
  const before = me.state.doc!.meta
  const calls = faux.state.callCount
  const changes = [
    { type: 'add_node', id: 'api', label: 'API', zone: 'service', icon: 'no such thing' },
    { type: 'add_node', id: 'db', label: 'DB', zone: 'data', icon: 'redis' },
  ]
  const start = { template: 'web-service', title: '구조', language: 'ko' }
  const draw = (reply: string, list: Record<string, string>[]) => fauxAssistantMessage([fauxToolCall('edit_diagram', { start, changes: list, reply })], { stopReason: 'toolUse' })
  let history = ''
  // 틀을 빠뜨렸거나 틀린 것이 있으면 답을 보여 주지 않고 다시 시킨다.
  faux.setResponses([
    fauxAssistantMessage([fauxToolCall('edit_diagram', { changes, reply: '거짓말' })], { stopReason: 'toolUse' }),
    draw('거짓말', [{ type: 'connect', from: 'a', to: 'b' }]),
    draw('그렸습니다.', changes),
    (context) => {
      history = JSON.stringify(context.messages)
      return fauxAssistantMessage('네')
    },
  ])
  me.send({ type: 'chat', text: '그려줘', model })
  await settled(me, 5)
  assert.equal(faux.state.callCount - calls, 3)
  assert.deepEqual(
    me.state.chat.map((i) => (i.role === 'tool' ? i.state : 'text' in i && i.text)),
    ['그려줘', 'failed', 'failed', 'done', '그렸습니다.'],
  )
  const { meta, nodes } = me.state.doc!
  assert.deepEqual([meta.template, meta.title, nodes['api']!.icon, nodes['db']!.icon], ['web-service', '구조', undefined, 'logos:redis'])

  me.send({ type: 'chat', text: '고마워', model })
  await settled(me, 7)
  assert.match(history, /그렸습니다/)
  me.send({ type: 'undo' })
  await me.until(() => !Object.keys(me.state.doc!.nodes).length)
  assert.deepEqual(me.state.doc!.meta, before)
  me.ws.close()
})

test('AI 오류를 알리고, 그다음 요청은 정상으로 처리한다', { timeout: 5000 }, async () => {
  const me = browser('chat-errors', 'user-eeee')
  await me.until(() => me.state.doc)
  me.send({ type: 'chat', text: 'a', model: 'anthropic/claude-sonnet-5-6' })
  await settled(me, 2)
  assert.deepEqual(me.state.chat[1], { role: 'error', code: 'key' })

  faux.setResponses([fauxAssistantMessage('', { stopReason: 'error', errorMessage: 'invalid x-api-key' }), fauxAssistantMessage('ok')])
  me.send({ type: 'chat', text: 'b', model })
  await settled(me, 4)
  assert.deepEqual(me.state.chat[3], { role: 'error', code: 'provider', text: 'invalid x-api-key' })
  me.send({ type: 'chat', text: 'c', model })
  await settled(me, 6)
  assert.deepEqual(me.state.chat[5], { role: 'assistant', text: 'ok' })

  faux.setResponses([fauxAssistantMessage('', { stopReason: 'error', errorMessage: '401 {"type":"error"}' })])
  me.send({ type: 'chat', text: 'k', model })
  await settled(me, 8)
  assert.deepEqual(me.state.chat[7], { role: 'error', code: 'rejected' })

  const calls = faux.state.callCount
  faux.setResponses(Array.from({ length: MAX_TURNS + 5 }, () => fauxAssistantMessage([fauxToolCall('get_diagram', {})], { stopReason: 'toolUse' })))
  me.send({ type: 'chat', text: 'd', model })
  await settled(me, 9 + MAX_TURNS + 1)
  assert.deepEqual(me.state.chat.at(-1), { role: 'error', code: 'limit' })
  assert.equal(faux.state.callCount - calls, MAX_TURNS)

  // 답을 기다리는 중에 멈추면 바로 다음 요청을 받을 수 있다.
  faux.setResponses([() => new Promise((r) => setTimeout(() => r(fauxAssistantMessage('late')), 150)), fauxAssistantMessage('next')])
  me.send({ type: 'chat_reset' })
  await me.until(() => !me.state.chat.length)
  me.send({ type: 'chat', text: 'e', model })
  await me.until(() => me.state.busy)
  await new Promise((r) => setTimeout(r, 30))
  me.send({ type: 'chat_stop' })
  await settled(me, 1)
  me.send({ type: 'chat', text: 'f', model })
  await settled(me, 3)
  assert.deepEqual(
    me.state.chat.map((i) => ('text' in i ? i.text : i.role)),
    ['e', 'f', 'next'],
  )
  me.ws.close()
})
