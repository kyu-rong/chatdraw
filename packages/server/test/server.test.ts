import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { IconLibrary } from '@any-draw/icons'
import { start } from './harness.ts'

const { dir, server, call, browser } = await start()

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
    changes: [
      { type: 'add_node', id: 'redis', label: 'Redis', zone: 'data', icon: 'logos:redis' },
      { type: 'connect', from: 'api', to: 'redis' },
    ],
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
  assert.deepEqual(JSON.parse(icon.text).iconsNotFound, ['logos:nope'])
  const swap = await call('edit_diagram', { diagram: 'bad', request: 'y', changes: [{ type: 'update_node', id: 'a', icon: 'nope' }] })
  assert.ok(swap.error)
  assert.match(swap.text, /search_icons/)
  assert.ok((await call('get_diagram', { diagram: '../etc' })).error)
})

test('다른 사이트에서 온 요청은 거절한다', async () => {
  const status = (headers: Record<string, string>) => new Promise((resolve) => request(`${server.origin}/api/icons?q=redis`, { headers }, (res) => resolve(res.resume().statusCode)).end())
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

test('변경이 쉬지 않고 이어져도 도중에 저장한다', { timeout: 5000 }, async () => {
  const me = browser('steady', 'user-aaaa')
  await me.until(() => me.state.doc)
  for (let i = 0; i < 12; i++) {
    me.send({ type: 'submit', txId: `t${i}`, commands: [{ type: 'add_node', id: `n${i}`, label: `${i}` }] })
    await sleep(60)
  }
  assert.ok(Object.keys(JSON.parse(await readFile(join(dir, 'steady.anydraw.json'), 'utf8')).nodes).length > 3)
  me.ws.close()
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
  session.submit(me, [
    { type: 'draw_node', id: 'a', label: 'A', x: 0, y: 0 },
    { type: 'update_node', id: 'a', icon: logo },
  ])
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

test('작업을 다시 시작할 때와 AI가 고치기 전의 그림을 남기고, 되돌린 것도 한 번에 취소한다', { timeout: 5000 }, async () => {
  const at = (path: string) => `${server.origin}/api/diagrams/${path}`
  const versions = async () => (await (await fetch(at('past/versions'))).json()) as { at: number; why: string; name?: string }[]
  const post = (path: string, body: object) => fetch(at(path), { method: 'POST', body: JSON.stringify(body) })
  const me = browser('past', 'user-past')
  await me.until(() => me.state.doc)
  me.send({ type: 'submit', txId: 'p1', commands: [{ type: 'draw_node', id: 'mine', label: '내 박스', x: 0, y: 0 }] })
  await me.until(() => me.state.doc!.nodes['mine'])
  assert.deepEqual(await versions(), [], '빈 그림은 남기지 않는다')
  const mine = me.state.doc!

  await call('edit_diagram', { diagram: 'past', request: '추가', changes: [{ type: 'add_node', id: 'redis', label: 'Redis' }] })
  await me.until(() => me.state.doc!.nodes['redis'])
  await post('past/versions', { name: '초안 확정' })
  const both = me.state.doc!
  const [named, before] = await versions()
  assert.deepEqual([named!.why, named!.name, before!.why], ['named', '초안 확정', 'ai'])

  assert.equal((await post(`past/versions/${before!.at}/restore`, { user: 'user-past' })).status, 200)
  await me.until(() => !me.state.doc!.nodes['redis'])
  assert.deepEqual(me.state.doc, mine)
  me.send({ type: 'undo' })
  await me.until(() => me.state.doc!.nodes['redis'])
  assert.deepEqual(me.state.doc, both)
  assert.equal((await versions()).length, 2, '마지막 기록과 같으면 다시 남기지 않는다')
  assert.equal((await post(`past/versions/${before!.at}/restore`, { user: '../x' })).status, 400)
  assert.equal((await fetch(at('..%2Fkeys/versions'))).status, 404)

  const list = (await (await fetch(`${server.origin}/api/diagrams`)).json()) as { id: string; words: string[] }[]
  const mineIn = list.find((d) => d.id === 'past')
  assert.deepEqual(mineIn, { ...mineIn, id: 'past', title: 'past', words: ['내 박스', 'Redis'] })
  assert.match(await (await fetch(`${server.origin}/thumbs/past.svg`)).text(), /Redis/)
  assert.doesNotMatch(await (await fetch(`${server.origin}/thumbs/past/${before!.at}.svg`)).text(), /Redis/)
  me.ws.close()
})

test('새 그림은 서로 다른 주소로 열리고 주소를 제목으로 쓰지 않는다', async () => {
  const open = async () => (await fetch(`${server.origin}/new`, { redirect: 'manual' })).headers.get('location')!
  const [a, b] = [await open(), await open()]
  assert.match(a, /^\/d\/d-[0-9a-f]{8}$/)
  assert.notEqual(a, b)
  const me = browser(a.slice(3), 'user-news')
  await me.until(() => me.state.doc)
  assert.equal(me.state.doc!.meta.title, 'Untitled')
  me.ws.close()
})
