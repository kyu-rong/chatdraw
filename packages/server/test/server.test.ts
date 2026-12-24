import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { applyPatches, type Doc, type ServerMessage } from '@any-draw/core'
import { WebSocket } from 'ws'
import { iconSvg, searchIcons, startServer } from '../src/index.ts'

let dir: string
let server: Awaited<ReturnType<typeof startServer>>
const mcp = new Client({ name: 'test', version: '0' })

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'any-draw-'))
  server = await startServer({ dir, webRoot: dir, port: 0 })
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
  const state = { doc: undefined as Doc | undefined, seen: [] as ServerMessage[] }
  const waiters: (() => void)[] = []
  ws.on('message', (raw) => {
    const m = JSON.parse(String(raw)) as ServerMessage
    if (m.type === 'welcome') state.doc = m.doc
    if (m.type === 'change') state.doc = applyPatches(state.doc!, m.patches)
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
  const rooms = new Rooms(own)
  await assert.rejects(rooms.open('broken'), /not a valid diagram/)
  const session = await rooms.open('ok')
  session.submit({ kind: 'human', id: 'me', name: '' }, [{ type: 'draw_node', id: 'a', label: 'A', x: 1, y: 2 }])
  await rooms.flush()
  assert.deepEqual((await new Rooms(own).open('ok')).doc, session.doc)
  assert.equal(await readFile(join(own, 'broken.anydraw.json'), 'utf8'), '{ <<<<<<< HEAD')
})

test('개발에 자주 쓰는 아이콘을 첫 번째 결과로 찾는다', () => {
  const expected: Record<string, string> = {
    redis: 'logos:redis', postgresql: 'logos:postgresql', kafka: 'logos:kafka-icon', docker: 'logos:docker-icon', kubernetes: 'logos:kubernetes',
    'aws s3': 'logos:aws-s3', 'aws lambda': 'logos:aws-lambda', cloudfront: 'logos:aws-cloudfront', mongodb: 'logos:mongodb-icon', 'next.js': 'logos:nextjs-icon', user: 'lucide:user',
  }
  for (const [query, id] of Object.entries(expected)) {
    assert.equal(searchIcons(query)[0], id, query)
    assert.ok(iconSvg(id))
  }
})
