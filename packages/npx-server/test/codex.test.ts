import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import type { AiStatus, Effort } from '@chatdraw/core'
import { start } from './harness.ts'

const { browser, server } = await start()

test('Codex draws with only the tools of chatdraw, reports failures and leaves no process behind', { timeout: 8000 }, async () => {
  const me = browser('codex', 'user-aaaa')
  const model = 'codex/gpt-6-sol'
  const send = async (text: string, effort?: Effort) => {
    await me.until(() => !me.state.busy)
    me.send({ type: 'chat', text, model, effort })
    await me.until(() => me.state.busy)
  }
  const ask = async (text: string, effort?: Effort) => {
    await send(text, effort)
    await me.until(() => !me.state.busy)
    return me.state.chat.at(-1)!
  }
  await me.until(() => me.state.doc)
  assert.deepEqual(await ask('Draw it', 'high'), { role: 'assistant', text: '{"effort":"high","tools":5,"others":{"notion":{"enabled":false}},"nodes":[1,2]}' })
  assert.deepEqual(Object.keys(me.state.doc!.nodes), ['api', 'db'])
  assert.equal(me.state.doc!.meta.title, 'By Codex')

  assert.deepEqual(await ask('fail'), { role: 'error', code: 'provider', text: "Codex: You've hit your usage limit.", from: 'codex' })
  const codex = async () => {
    const { providers } = (await (await fetch(`${server.origin}/api/ai`)).json()) as AiStatus
    const { connected, via, refused } = providers.find((p) => p.id === 'codex')!
    return { connected, via, refused }
  }
  assert.deepEqual(await codex(), { connected: 'app', via: 'Work Gateway', refused: false })
  assert.deepEqual(await ask('refuse'), { role: 'error', code: 'provider', text: 'Codex refused: unexpected status 401 Unauthorized', from: 'codex' })
  assert.deepEqual(await codex(), { connected: 'app', via: 'Work Gateway', refused: true })
  // Trying again takes the place of the error.
  const before = me.state.chat.length
  me.send({ type: 'chat', text: 'refuse', model, retry: true })
  await me.until(() => me.state.busy)
  await me.until(() => !me.state.busy)
  assert.equal(me.state.chat.length, before)
  await ask('Draw it')
  assert.equal((await codex()).refused, false)

  me.send({ type: 'chat', text: 'Draw this', model, images: ['data:image/jpeg;base64,QUJD'] })
  await me.until(() => me.state.busy)
  await me.until(() => !me.state.busy)
  assert.deepEqual(JSON.parse((me.state.chat.at(-1) as { text: string }).text).pictures, ['data:image/jpeg;base64,QUJD'])

  // Codex cuts a format this large, so it also has to be in the description.
  assert.deepEqual(await ask('format'), { role: 'assistant', text: 'true' })

  await send('wait')
  await me.until(() => me.state.chat.at(-1)?.role === 'assistant')
  me.send({ type: 'chat_stop' })
  await me.until(() => !me.state.busy)

  await new Promise((r) => setTimeout(r, 200))
  const running = spawnSync('ps', ['-axo', 'ppid,command'], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter((line) => line.trim().startsWith(`${process.pid} `) && line.includes('fake-codex.mjs'))
  assert.deepEqual(running, [])
  me.ws.close()
})
