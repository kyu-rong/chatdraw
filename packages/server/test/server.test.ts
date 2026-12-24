import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { createModels, fauxAssistantMessage, fauxProvider, fauxToolCall } from '@earendil-works/pi-ai'
import { applyPatches, type ChatItem, type Doc, type Effort, type ServerMessage } from '@any-draw/core'
import { IconLibrary } from '@any-draw/icons'
import { WebSocket } from 'ws'
import { MAX_TURNS, createAi, startServer } from '../src/index.ts'

let dir: string
let server: Awaited<ReturnType<typeof startServer>>
const faux = fauxProvider({ provider: 'faux' })
const mcp = new Client({ name: 'test', version: '0' })

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'any-draw-'))
  const ai = createAi(join(dir, 'keys', 'credentials.json'), join(import.meta.dirname, 'fake-claude.mjs'))
  for (const [provider, ids] of Object.entries(ai.offered)) for (const id of ids) assert.ok(ai.models.getModel(provider, id), id)
  ;(ai.models as ReturnType<typeof createModels>).setProvider(faux.provider)
  ai.offered = { ...ai.offered, faux: [faux.getModel().id] }
  server = await startServer({ dir, webRoot: dir, port: 0, ai, icons: new IconLibrary(join(dir, 'icons')) })
  await mcp.connect(new StreamableHTTPClientTransport(new URL(`${server.origin}/mcp`)) as Parameters<Client['connect']>[0])
})
after(async () => {
  await mcp.close()
  await server.close()
})

const call = async (name: string, args: Record<string, unknown>) => {
  const result = (await mcp.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] }
  return { error: result.isError, text: result.content[0]!.text }
}

function browser(room: string, user: string) {
  const ws = new WebSocket(`${server.origin.replace('http', 'ws')}/ws/${room}?user=${user}`)
  const state = { doc: undefined as Doc | undefined, seen: [] as ServerMessage[], chat: [] as ChatItem[], busy: false }
  const waiters: (() => void)[] = []
  ws.on('message', (raw) => {
    const m = JSON.parse(String(raw)) as ServerMessage
    if (m.type === 'welcome') state.doc = m.doc
    if (m.type === 'change') state.doc = applyPatches(state.doc!, m.patches)
    if (m.type === 'chat') {
      state.chat = [...state.chat.slice(0, m.from), ...m.items]
      state.busy = m.busy
    }
    state.seen.push(m)
    waiters.splice(0).forEach((w) => w())
  })
  const until = async (check: () => unknown) => {
    while (!check()) await new Promise<void>((r) => waiters.push(r))
  }
  return { state, until, ws, send: (m: object) => ws.send(JSON.stringify(m)) }
}

test('AI가 그리고, 사람이 옮기고, AI가 추가하고, 사람이 한 번에 취소한다', { timeout: 5000 }, async () => {
  const me = browser('checkout', 'user-aaaa')
  const peer = browser('checkout', 'user-bbbb')
  await me.until(() => me.state.doc)
  await peer.until(() => peer.state.doc)

  assert.match((await call('open_diagram', { diagram: 'checkout', template: 'web-service', title: '결제' })).text, /\/d\/checkout/)
  await call('edit_diagram', {
    diagram: 'checkout',
    request: '결제 시스템 그려줘',
    changes: [
      { type: 'add_node', id: 'api', label: 'API', zone: 'service' },
      { type: 'add_node', id: 'pg', label: 'PostgreSQL', zone: 'data', icon: 'logos:postgresql' },
      { type: 'connect', from: 'api', to: 'pg' },
    ],
  })
  await me.until(() => me.state.doc!.nodes['pg'])

  me.send({ type: 'submit', txId: 't1', commands: [{ type: 'move_node', id: 'api', x: -40, y: 260 }] })
  await me.until(() => me.state.doc!.nodes['api']!.pinned)
  const moved = me.state.doc!

  const second = await call('edit_diagram', {
    diagram: 'checkout',
    request: 'Redis 추가해줘',
    changes: [{ type: 'add_node', id: 'redis', label: 'Redis', zone: 'data', icon: 'logos:redis' }, { type: 'connect', from: 'api', to: 'redis' }],
  })
  assert.match(second.text, /"pinned":true/)
  await me.until(() => me.state.doc!.nodes['redis'])
  assert.deepEqual(me.state.doc!.nodes['api'], { ...moved.nodes['api'] })

  me.send({ type: 'undo' })
  await me.until(() => !me.state.doc!.nodes['redis'])
  assert.deepEqual(me.state.doc, moved)
  await peer.until(() => peer.state.seen.length === me.state.seen.length)
  assert.deepEqual(peer.state.doc, me.state.doc)
  me.ws.close()
  peer.ws.close()
})

test('잘못된 변경은 AI가 고칠 수 있는 설명과 함께 거절한다', async () => {
  await call('open_diagram', { diagram: 'bad', template: 'web-service' })
  const zone = await call('edit_diagram', { diagram: 'bad', request: 'x', changes: [{ type: 'add_node', id: 'a', label: 'A' }] })
  assert.ok(zone.error)
  assert.match(zone.text, /client, edge, service/)
  const icon = await call('edit_diagram', { diagram: 'bad', request: 'x', changes: [{ type: 'add_node', id: 'a', label: 'A', zone: 'data', icon: 'logos:nope' }] })
  assert.match(icon.text, /search_icons/)
  assert.ok((await call('get_diagram', { diagram: '../etc' })).error)
})

test('다른 사이트에서 온 요청은 거절한다', async () => {
  const status = (headers: Record<string, string>) =>
    new Promise((resolve) => request(`${server.origin}/api/icons?q=redis`, { headers }, (res) => resolve(res.resume().statusCode)).end())
  assert.equal(await status({ origin: 'https://evil.example' }), 403)
  assert.equal(await status({ host: 'evil.example' }), 403)
  assert.equal(await status({}), 200)
})

test('그림은 파일로 남고, 깨진 파일은 덮어쓰지 않는다', async () => {
  const own = await mkdtemp(join(tmpdir(), 'any-draw-'))
  await writeFile(join(own, 'broken.anydraw.json'), '{ <<<<<<< HEAD')
  const { Rooms } = await import('../src/index.ts')
  const library = new IconLibrary(join(own, 'icons'))
  const rooms = new Rooms(own, library)
  await assert.rejects(rooms.open('broken'), /not a valid diagram/)
  const session = await rooms.open('ok')
  session.submit({ kind: 'human', id: 'me', name: '' }, [{ type: 'draw_node', id: 'a', label: 'A', x: 1, y: 2 }])
  await rooms.flush()
  assert.deepEqual((await new Rooms(own, library).open('ok')).doc, session.doc)
  assert.equal(await readFile(join(own, 'broken.anydraw.json'), 'utf8'), '{ <<<<<<< HEAD')
})

test('그림에 쓴 아이콘은 보관함에서 사라져도 그림에 남는다', async () => {
  const own = await mkdtemp(join(tmpdir(), 'any-draw-'))
  const { Rooms } = await import('../src/index.ts')
  const icons = join(own, 'icons')
  const library = new IconLibrary(icons)
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>'
  const logo = library.own.add('회사 로고.svg', svg)!
  const rooms = new Rooms(own, library)
  const session = await rooms.open('a')
  const me = { kind: 'human', id: 'me', name: '' } as const
  session.submit(me, [{ type: 'draw_node', id: 'a', label: 'A', x: 0, y: 0 }, { type: 'update_node', id: 'a', icon: logo }])
  await rm(icons, { recursive: true })
  session.submit(me, [{ type: 'update_node', id: 'a', icon: null }])
  session.undo(me)
  await rooms.flush()
  assert.equal(await new Rooms(own, new IconLibrary(icons, [])).icon('a', logo), svg)
})

test('직접 올린 SVG를 AI가 찾아 쓰고, 주소를 열어도 스크립트가 실행되지 않는다', async () => {
  const add = (svg: string) => fetch(`${server.origin}/api/icons`, { method: 'POST', body: JSON.stringify({ name: '우리 결제.svg', svg }) })
  assert.equal((await add('<html><script>1</script></html>')).status, 400)
  const id = (await (await add('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>')).json()) as string
  assert.deepEqual(JSON.parse((await call('search_icons', { queries: ['우리 결제'] })).text), { '우리 결제': [id] })
  assert.ok(!(await call('edit_diagram', { diagram: 'own-icon', request: 'x', changes: [{ type: 'add_node', id: 'a', label: 'A', icon: id }] })).error)
  const res = await fetch(`${server.origin}/icons/own-icon/${encodeURIComponent(id)}`)
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-security-policy')!, /default-src 'none'.*sandbox/)
})

const model = () => `faux/${faux.getModel().id}`
const settled = (b: ReturnType<typeof browser>, items: number) => b.until(() => !b.state.busy && b.state.chat.length >= items)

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
      return fauxAssistantMessage([fauxToolCall('open_diagram', { template: 'web-service', language: 'ko', diagram: 'other' })], { stopReason: 'toolUse' })
    },
    fauxAssistantMessage([fauxToolCall('edit_diagram', { changes: [{ type: 'add_node', id: 'api', label: 'API' }] })], { stopReason: 'toolUse' }),
    fauxAssistantMessage([fauxToolCall('edit_diagram', { changes: [{ type: 'add_node', id: 'api', label: 'API', zone: 'service' }] })], { stopReason: 'toolUse' }),
    fauxAssistantMessage([fauxToolCall('edit_diagram', { changes: [{ type: 'add_node', id: 'db', label: 'DB', zone: 'data' }] })], { stopReason: 'toolUse' }),
    fauxAssistantMessage('API와 DB를 그렸습니다.'),
  ])
  me.send({ type: 'chat', text: '그려줘', model: model() })
  await settled(me, 6)
  assert.match(prompt, /<diagram>/)
  assert.deepEqual(me.state.chat, [
    { role: 'user', text: '그려줘' },
    { role: 'tool', name: 'open_diagram', state: 'done' },
    { role: 'tool', name: 'edit_diagram', state: 'failed', steps: [] },
    { role: 'tool', name: 'edit_diagram', state: 'done', steps: [{ type: 'add_node', id: 'api', text: 'API' }] },
    { role: 'tool', name: 'edit_diagram', state: 'done', steps: [{ type: 'add_node', id: 'db', text: 'DB' }] },
    { role: 'assistant', text: 'API와 DB를 그렸습니다.' },
  ])
  assert.deepEqual(Object.keys(me.state.doc!.nodes), ['api', 'db'])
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

const box = (id: string) => ({ type: 'add_node', id, label: id.toUpperCase(), zone: 'service' })
const draws = (...changes: Record<string, string>[]) => fauxAssistantMessage([fauxToolCall('edit_diagram', { changes })], { stopReason: 'toolUse' })
const nodes = (b: ReturnType<typeof browser>) => Object.keys(b.state.doc!.nodes)
const toolItem = (b: ReturnType<typeof browser>) => b.state.chat.find((i) => i.role === 'tool')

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
  me.send({ type: 'chat', text: '그려줘', model: model() })
  await me.until(() => nodes(me).length === 1)
  assert.equal(calls, 0) // 첫 호출이 끝나기 전에 이미 보인다.
  me.send({ type: 'submit', txId: 'h', commands: [{ type: 'draw_node', id: 'mine', label: 'M', x: 900, y: 900 }] })
  await me.until(() => !me.state.busy && me.state.chat.at(-1)?.role === 'assistant')

  assert.deepEqual(me.state.chat.flatMap((i) => (i.role === 'tool' ? [[i.state, i.steps?.map((s) => s.text)]] : [])), [
    ['failed', ['A', 'B', 'A → B']],
    ['done', ['A', 'B', 'C', 'A → B']],
  ])
  assert.deepEqual(nodes(me).sort(), ['a', 'b', 'c', 'mine'])
  me.send({ type: 'undo' }) // 가장 최근 것부터: AI의 요청 전체
  await me.until(() => nodes(me).length === 1)
  assert.deepEqual(nodes(me), ['mine'])
  me.ws.close()
})

test('그리는 도중 멈추면 그린 데까지 남고, 취소하면 지우고 멈춘다', { timeout: 8000 }, async () => {
  const many = Array.from({ length: 12 }, (_, i) => box(`n${i}`))
  for (const [room, how] of [['live-stop', 'chat_stop'], ['live-undo', 'undo']] as const) {
    const me = browser(room, 'user-gggg')
    await me.until(() => me.state.doc)
    me.send({ type: 'submit', txId: 't', commands: [{ type: 'set_template', template: 'web-service' }] })
    faux.setResponses([draws(...many), fauxAssistantMessage('다시 그리면 안 된다')])
    me.send({ type: 'chat', text: '그려줘', model: model() })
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

test('AI 오류를 알리고, 그다음 요청은 정상으로 처리한다', { timeout: 5000 }, async () => {
  const me = browser('chat-errors', 'user-eeee')
  await me.until(() => me.state.doc)
  me.send({ type: 'chat', text: 'a', model: 'anthropic/claude-sonnet-5-6' })
  await settled(me, 2)
  assert.deepEqual(me.state.chat[1], { role: 'error', code: 'key' })

  faux.setResponses([fauxAssistantMessage('', { stopReason: 'error', errorMessage: 'invalid x-api-key' }), fauxAssistantMessage('ok')])
  me.send({ type: 'chat', text: 'b', model: model() })
  await settled(me, 4)
  assert.deepEqual(me.state.chat[3], { role: 'error', code: 'provider', text: 'invalid x-api-key' })
  me.send({ type: 'chat', text: 'c', model: model() })
  await settled(me, 6)
  assert.deepEqual(me.state.chat[5], { role: 'assistant', text: 'ok' })

  faux.setResponses([fauxAssistantMessage('', { stopReason: 'error', errorMessage: '401 {"type":"error"}' })])
  me.send({ type: 'chat', text: 'k', model: model() })
  await settled(me, 8)
  assert.deepEqual(me.state.chat[7], { role: 'error', code: 'rejected' })

  const calls = faux.state.callCount
  faux.setResponses(Array.from({ length: MAX_TURNS + 5 }, () => fauxAssistantMessage([fauxToolCall('get_diagram', {})], { stopReason: 'toolUse' })))
  me.send({ type: 'chat', text: 'd', model: model() })
  await settled(me, 9 + MAX_TURNS + 1)
  assert.deepEqual(me.state.chat.at(-1), { role: 'error', code: 'limit' })
  assert.equal(faux.state.callCount - calls, MAX_TURNS)

  // 답을 기다리는 중에 멈추면 바로 다음 요청을 받을 수 있다.
  faux.setResponses([() => new Promise((r) => setTimeout(() => r(fauxAssistantMessage('late')), 150)), fauxAssistantMessage('next')])
  me.send({ type: 'chat_reset' })
  await me.until(() => !me.state.chat.length)
  me.send({ type: 'chat', text: 'e', model: model() })
  await me.until(() => me.state.busy)
  await new Promise((r) => setTimeout(r, 30))
  me.send({ type: 'chat_stop' })
  await settled(me, 1)
  me.send({ type: 'chat', text: 'f', model: model() })
  await settled(me, 3)
  assert.deepEqual(me.state.chat.map((i) => ('text' in i ? i.text : i.role)), ['e', 'f', 'next'])
  me.ws.close()
})

test('키는 본인만 읽는 파일에 저장하고, 응답에 담지 않는다', async () => {
  const put = (provider: string, key: string, headers = {}) => fetch(`${server.origin}/api/ai/keys/${provider}`, { method: 'PUT', body: JSON.stringify({ key }), headers })
  const saved = await (await put('openai', 'test-key-123456')).text()
  assert.doesNotMatch(saved, /test-key/)
  assert.ok(JSON.parse(saved).models.some((m: { id: string }) => m.id === 'openai/gpt-6.2-sol'))
  assert.equal((await stat(join(dir, 'keys', 'credentials.json'))).mode & 0o777, 0o600)
  assert.equal((await put('anthropic', 'sk-ant-oat01-example')).status, 400)
  assert.equal((await put('unknown', 'test-key-123456')).status, 404)
  assert.equal((await put('openai', 'test-key-123456', { origin: 'https://evil.example' })).status, 403)
  const removed = await (await fetch(`${server.origin}/api/ai/keys/openai`, { method: 'DELETE' })).json()
  assert.equal(removed.providers.find((p: { id: string }) => p.id === 'openai').connected, undefined)
})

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
  assert.deepEqual(await ask('실패'), { role: 'error', code: 'provider', text: 'usage limit reached' })
  assert.deepEqual(await ask('반복'), { role: 'error', code: 'limit' })
  await new Promise((r) => setTimeout(r, 200))
  const running = spawnSync('ps', ['-axo', 'ppid,command'], { encoding: 'utf8' }).stdout.split('\n').filter((line) => line.trim().startsWith(`${process.pid} `) && line.includes('fake-claude.mjs'))
  assert.deepEqual(running, [])
  me.ws.close()
})

test('브라우저 로그인은 허용된 제공사에만 열고, 다시 시작하면 앞의 것을 끝낸다', { timeout: 8000 }, async () => {
  const path = (id: string) => `${server.origin}/api/ai/login/${id}`
  assert.equal((await fetch(path('anthropic'), { method: 'POST' })).status, 404)
  const start = async () => new URL(((await (await fetch(path('openrouter'), { method: 'POST' })).json()) as { url: string }).url)
  assert.equal((await start()).host, 'openrouter.ai')
  const first = fetch(path('openrouter'))
  await new Promise((r) => setTimeout(r, 50))
  await start()
  assert.equal((await first).status, 400)
})
