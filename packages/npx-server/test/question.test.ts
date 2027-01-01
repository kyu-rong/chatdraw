import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fauxAssistantMessage, fauxToolCall, getCurrentTools } from '@earendil-works/pi-ai'
import { promptOf } from '../src/ai/installed-app.ts'
import { box, draws, nodes, settled, start } from './harness.ts'

const { faux, browser, model } = await start()
const question = 'Which part of the service?'
const options = [
  { label: 'The sign-up steps', note: 'What a new user does' },
  { label: 'The servers', note: 'What runs where' },
]
const asks = fauxAssistantMessage([fauxToolCall('ask_user', { question, options })], { stopReason: 'toolUse' })

test('a question ends the request, and its answer is drawn without another question', { timeout: 5000 }, async () => {
  const me = browser('ask', 'user-aaaa')
  await me.until(() => me.state.doc)
  me.send({ type: 'submit', txId: 't', commands: [{ type: 'set_template', template: 'web-service' }] })
  const offered: boolean[] = []
  let talk = ''
  const seen =
    (reply: ReturnType<typeof draws>) =>
    (context: Parameters<typeof promptOf>[0]): ReturnType<typeof draws> => {
      offered.push(getCurrentTools(context.messages).some((tool) => tool.name === 'ask_user'))
      talk = promptOf(context).text
      return reply
    }
  faux.setResponses([seen(asks), seen(draws(box('a'))), fauxAssistantMessage('Drew it.'), seen(fauxAssistantMessage('Hello'))])

  me.send({ type: 'chat', text: 'Draw our service', model })
  await settled(me, 2)
  assert.deepEqual(me.state.chat.at(-1), { role: 'question', text: question, options })
  assert.deepEqual(nodes(me), [])

  me.send({ type: 'chat', text: 'The servers', model })
  await settled(me, 5)
  assert.deepEqual(nodes(me), ['a'])
  // Apps on this computer get the conversation as text, so the question has to be in it.
  assert.ok(talk.includes(`assistant: ${question} (The sign-up steps / The servers)`))

  me.send({ type: 'chat', text: 'Hi', model })
  await settled(me, 7)
  assert.deepEqual(offered, [true, false, true])
  me.ws.close()
})
