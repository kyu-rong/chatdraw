import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat, writeFile, rename } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { IconLibrary } from '@chatdraw/icons'
import { start } from './harness.ts'

const { dir, server, call, browser } = await start()

test('the AI draws, a person moves, the AI adds, and the person undoes it in one step', { timeout: 5000 }, async () => {
  const me = browser('checkout', 'user-aaaa')
  const peer = browser('checkout', 'user-bbbb')
  await me.until(() => me.state.doc)
  await peer.until(() => peer.state.doc)

  assert.match((await call('open_diagram', { diagram: 'checkout', template: 'web-service', title: 'Payment' })).text, /\/d\/checkout/)
  await call('edit_diagram', {
    diagram: 'checkout',
    request: 'Draw a payment system',
    changes: [
      { type: 'add_node', id: 'api', label: 'API', zone: 'service' },
      { type: 'add_node', id: 'pg', label: 'PostgreSQL', zone: 'data', icon: 'logos:postgresql' },
      { type: 'connect', from: 'api', to: 'pg' },
    ],
  })
  await me.until(() => me.state.doc!.nodes['pg'])

  me.send({ type: 'submit', txId: 't1', commands: [{ type: 'update_node', id: 'api', x: -40, y: 260 }] })
  await me.until(() => me.state.doc!.nodes['api']!.pinned)
  const moved = me.state.doc!

  const second = await call('edit_diagram', {
    diagram: 'checkout',
    request: 'Add Redis',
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

test('rejects an invalid change with an explanation the AI can act on', async () => {
  await call('open_diagram', { diagram: 'bad', template: 'web-service' })
  const zone = await call('edit_diagram', { diagram: 'bad', request: 'x', changes: [{ type: 'add_node', id: 'a', label: 'A' }] })
  assert.ok(zone.error)
  assert.match(zone.text, /client, edge, service/)
  const icon = await call('edit_diagram', { diagram: 'bad', request: 'x', changes: [{ type: 'add_node', id: 'a', label: 'A', zone: 'data', icon: 'logos:nope' }] })
  assert.deepEqual(JSON.parse(icon.text).iconsNotFound, ['logos:nope'])
  const word = await call('edit_diagram', { diagram: 'bad', request: 'x', changes: [{ type: 'add_node', id: 'go', label: 'Go', zone: 'data', icon: 'go' }] })
  assert.match(JSON.parse(word.text).iconsNotFound[0], /"go logo"/)
  const swap = await call('edit_diagram', { diagram: 'bad', request: 'y', changes: [{ type: 'update_node', id: 'a', icon: 'nope' }] })
  assert.ok(swap.error)
  assert.match(swap.text, /search_icons/)
  assert.ok((await call('get_diagram', { diagram: '../etc' })).error)
})

test('rejects requests from other sites', async () => {
  const status = (headers: Record<string, string>) => new Promise((resolve) => request(`${server.origin}/api/icons?q=redis`, { headers }, (res) => resolve(res.resume().statusCode)).end())
  assert.equal(await status({ origin: 'https://evil.example' }), 403)
  assert.equal(await status({ host: 'evil.example' }), 403)
  assert.equal(await status({}), 200)
})

test('diagrams are kept as files, and a broken file is not overwritten', async () => {
  const own = await mkdtemp(join(tmpdir(), 'chatdraw-'))
  await writeFile(join(own, 'broken.chatdraw.json'), '{ <<<<<<< HEAD')
  const { Rooms } = await import('../src/index.ts')
  const library = new IconLibrary(join(own, 'icons'))
  const rooms = new Rooms(own, library)
  await assert.rejects(rooms.open('broken'), /not a valid diagram/)
  const session = await rooms.open('ok')
  session.submit({ kind: 'human', id: 'me', name: '' }, [{ type: 'add_node', id: 'a', label: 'A', x: 1, y: 2 }])
  await rooms.flush()
  assert.deepEqual((await new Rooms(own, library).open('ok')).doc, session.doc)
  assert.equal(await readFile(join(own, 'broken.chatdraw.json'), 'utf8'), '{ <<<<<<< HEAD')
})

test('a file from a newer chatdraw is neither opened nor overwritten, and files say their format', async () => {
  const own = await mkdtemp(join(tmpdir(), 'chatdraw-'))
  const { Rooms } = await import('../src/index.ts')
  const library = new IconLibrary(join(own, 'icons'))
  const [first, path] = [new Rooms(own, library), join(own, 'plan.chatdraw.json')]
  const me = { kind: 'human', id: 'me', name: '' } as const
  ;(await first.open('plan')).submit(me, [{ type: 'add_node', id: 'a', label: 'A', x: 1, y: 2 }])
  await first.flush()
  const { format, ...file } = JSON.parse(await readFile(path, 'utf8'))
  assert.equal(format, '1.0.0')

  // Files from before there was a number open as they are.
  await writeFile(path, JSON.stringify(file))
  assert.equal((await new Rooms(own, library).open('plan')).doc.nodes['a']!.label, 'A')

  const newer = JSON.stringify({ format: '999.0.0', ...file })
  await writeFile(path, newer)
  const rooms = new Rooms(own, library)
  await assert.rejects(rooms.open('plan'), /newer chatdraw.*npx chatdraw@latest/)
  assert.deepEqual(
    (await rooms.list()).map((d) => d.id),
    ['plan'],
  )
  await rooms.flush()
  assert.equal(await readFile(path, 'utf8'), newer)
})

test('what a later minor format adds stays in the file, also after a change', async () => {
  const own = await mkdtemp(join(tmpdir(), 'chatdraw-'))
  const { Rooms } = await import('../src/index.ts')
  const [library, path] = [new IconLibrary(join(own, 'icons')), join(own, 'plan.chatdraw.json')]
  const node = { id: 'a', label: 'A', x: 0, y: 0, glow: 'soft' }
  const later = {
    format: '1.99.0',
    meta: { title: 'Plan', template: 'free', theme: 'clean', mood: 'calm' },
    nodes: { a: node },
    edges: {},
    groups: { g: { id: 'g', label: 'G', tilt: 3 } },
    layers: { one: 1 },
  }
  await writeFile(path, JSON.stringify(later))
  const rooms = new Rooms(own, library)
  ;(await rooms.open('plan')).submit({ kind: 'human', id: 'me', name: '' }, [{ type: 'update_node', id: 'a', label: 'B' }])
  await rooms.flush()
  const saved = JSON.parse(await readFile(path, 'utf8'))
  assert.deepEqual([saved.format, saved.nodes.a, saved.meta.mood, saved.groups.g.tilt, saved.layers], ['1.99.0', { ...node, label: 'B' }, 'calm', 3, { one: 1 }])
})

test('an outline lets go of a box that an older chatdraw removed without knowing about it', async () => {
  const own = await mkdtemp(join(tmpdir(), 'chatdraw-'))
  const { Rooms } = await import('../src/index.ts')
  const file = {
    format: '1.1.0',
    meta: { title: 'Plan', template: 'free', theme: 'clean' },
    nodes: { a: { id: 'a', label: 'A', x: 0, y: 0 } },
    edges: {},
    groups: { o: { id: 'o', label: 'O', around: ['a', 'gone'] } },
  }
  await writeFile(join(own, 'plan.chatdraw.json'), JSON.stringify(file))
  assert.deepEqual((await new Rooms(own, new IconLibrary(join(own, 'icons'))).open('plan')).doc.groups['o']!.around, ['a'])
})

test('diagrams saved under the old name open and stay in the same file', async () => {
  const own = await mkdtemp(join(tmpdir(), 'chatdraw-'))
  const { Rooms } = await import('../src/index.ts')
  const library = new IconLibrary(join(own, 'icons'))
  const first = new Rooms(own, library)
  ;(await first.open('old')).submit({ kind: 'human', id: 'me', name: '' }, [{ type: 'add_node', id: 'a', label: 'A', x: 1, y: 2 }])
  await first.flush()
  await rename(join(own, 'old.chatdraw.json'), join(own, 'old.anydraw.json'))
  const rooms = new Rooms(own, library)
  assert.deepEqual(
    (await rooms.list()).map((d) => d.id),
    ['old'],
  )
  ;(await rooms.open('old')).submit({ kind: 'human', id: 'me', name: '' }, [{ type: 'add_node', id: 'b', label: 'B', x: 9, y: 9 }])
  await rooms.flush()
  assert.deepEqual(Object.keys(JSON.parse(await readFile(join(own, 'old.anydraw.json'), 'utf8')).nodes), ['a', 'b'])
  await assert.rejects(readFile(join(own, 'old.chatdraw.json')))
})

test('saves midway even when changes keep coming', { timeout: 5000 }, async () => {
  const me = browser('steady', 'user-aaaa')
  await me.until(() => me.state.doc)
  for (let i = 0; i < 12; i++) {
    me.send({ type: 'submit', txId: `t${i}`, commands: [{ type: 'add_node', id: `n${i}`, label: `${i}` }] })
    await sleep(60)
  }
  assert.ok(Object.keys(JSON.parse(await readFile(join(dir, 'steady.chatdraw.json'), 'utf8')).nodes).length > 3)
  me.ws.close()
})

test('icons used in a diagram stay in it after they disappear from the library', async () => {
  const own = await mkdtemp(join(tmpdir(), 'chatdraw-'))
  const { Rooms } = await import('../src/index.ts')
  const icons = join(own, 'icons')
  const library = new IconLibrary(icons)
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>'
  const logo = library.own.add('Company logo.svg', svg)!
  const rooms = new Rooms(own, library)
  const session = await rooms.open('a')
  const me = { kind: 'human', id: 'me', name: '' } as const
  session.submit(me, [
    { type: 'add_node', id: 'a', label: 'A', x: 0, y: 0 },
    { type: 'update_node', id: 'a', icon: logo },
  ])
  await rm(icons, { recursive: true })
  session.submit(me, [{ type: 'update_node', id: 'a', icon: null }])
  session.undo(me)
  await rooms.flush()
  assert.equal(await new Rooms(own, new IconLibrary(icons, [])).icon('a', logo), svg)
})

test('the AI names people, and the app draws each of them the same way everywhere', async () => {
  await call('open_diagram', { diagram: 'people', template: 'free' })
  const { error, text } = await call('edit_diagram', {
    diagram: 'people',
    request: 'A lesson',
    changes: [
      { type: 'add_node', id: 'a', label: 'Lesson', icon: 'people:teach', people: ['Mina', 'Joon'] },
      { type: 'add_node', id: 'b', label: 'Way home', icon: 'people:walk-phone-9', people: ['Joon'] },
    ],
  })
  assert.ok(!error, text)
  assert.match(text, /people:teach-1-2/)
  assert.match(text, /people:walk-phone-2/)
  assert.match(await (await fetch(`${server.origin}/icons/people/people%3Awalk-phone-2`)).text(), /^<svg/)
})

test('the AI finds and uses an uploaded SVG, and opening its address runs no script', async () => {
  const add = (svg: string) => fetch(`${server.origin}/api/icons`, { method: 'POST', body: JSON.stringify({ name: 'Zephyrpay.svg', svg }) })
  assert.equal((await add('<html><script>1</script></html>')).status, 400)
  const id = (await (await add('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>')).json()) as string
  assert.deepEqual(JSON.parse((await call('search_icons', { queries: ['Zephyrpay'] })).text), { Zephyrpay: [id] })
  assert.ok(!(await call('edit_diagram', { diagram: 'own-icon', request: 'x', changes: [{ type: 'add_node', id: 'a', label: 'A', icon: id }] })).error)
  const res = await fetch(`${server.origin}/icons/own-icon/${encodeURIComponent(id)}`)
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-security-policy')!, /default-src 'none'.*sandbox/)
})

test('stores keys in a file only the owner can read, and leaves them out of responses', async () => {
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

test('opens browser login only for allowed providers, and starting again ends the previous one', { timeout: 8000 }, async () => {
  const path = (id: string) => `${server.origin}/api/ai/login/${id}`
  assert.equal((await fetch(path('anthropic'), { method: 'POST' })).status, 404)
  const start = async () => new URL(((await (await fetch(path('openrouter'), { method: 'POST' })).json()) as { url: string }).url)
  assert.equal((await start()).host, 'openrouter.ai')
  const first = fetch(path('openrouter'))
  await new Promise((r) => setTimeout(r, 50))
  await start()
  assert.equal((await first).status, 400)
})

test('keeps a version when work resumes and before the AI edits, and restoring is undone in one step', { timeout: 5000 }, async () => {
  const at = (path: string) => `${server.origin}/api/diagrams/${path}`
  const versions = async () => (await (await fetch(at('past/versions'))).json()) as { at: number; why: string; name?: string }[]
  const post = (path: string, body: object) => fetch(at(path), { method: 'POST', body: JSON.stringify(body) })
  const me = browser('past', 'user-past')
  await me.until(() => me.state.doc)
  me.send({ type: 'submit', txId: 'p1', commands: [{ type: 'add_node', id: 'mine', label: 'My box', x: 0, y: 0 }] })
  await me.until(() => me.state.doc!.nodes['mine'])
  assert.deepEqual(await versions(), [], 'an empty diagram is not kept')
  const mine = me.state.doc!

  await call('edit_diagram', { diagram: 'past', request: 'Add', changes: [{ type: 'add_node', id: 'redis', label: 'Redis' }] })
  await me.until(() => me.state.doc!.nodes['redis'])
  await post('past/versions', { name: 'Draft approved' })
  const both = me.state.doc!
  const [named, before] = await versions()
  assert.deepEqual([named!.why, named!.name, before!.why], ['named', 'Draft approved', 'ai'])

  assert.equal((await post(`past/versions/${before!.at}/restore`, { user: 'user-past' })).status, 200)
  await me.until(() => !me.state.doc!.nodes['redis'])
  assert.deepEqual(me.state.doc, mine)
  me.send({ type: 'undo' })
  await me.until(() => me.state.doc!.nodes['redis'])
  assert.deepEqual(me.state.doc, both)
  assert.equal((await versions()).length, 2, 'not kept again when it equals the last version')
  assert.equal((await post(`past/versions/${before!.at}/restore`, { user: '../x' })).status, 400)
  assert.equal((await fetch(at('..%2Fkeys/versions'))).status, 404)

  const list = (await (await fetch(`${server.origin}/api/diagrams`)).json()) as { id: string; words: string[] }[]
  const mineIn = list.find((d) => d.id === 'past')
  assert.deepEqual(mineIn, { ...mineIn, id: 'past', title: 'past', words: ['My box', 'Redis'] })
  assert.match(await (await fetch(`${server.origin}/thumbs/past.svg`)).text(), /Redis/)
  assert.doesNotMatch(await (await fetch(`${server.origin}/thumbs/past/${before!.at}.svg`)).text(), /Redis/)
  me.ws.close()
})

test('new diagrams open at different addresses, which are not used as titles', async () => {
  const open = async () => (await fetch(`${server.origin}/new`, { redirect: 'manual' })).headers.get('location')!
  const [a, b] = [await open(), await open()]
  assert.match(a, /^\/d\/d-[0-9a-f]{8}$/)
  assert.notEqual(a, b)
  const me = browser(a.slice(3), 'user-news')
  await me.until(() => me.state.doc)
  assert.equal(me.state.doc!.meta.title, 'Untitled')
  me.ws.close()
})
