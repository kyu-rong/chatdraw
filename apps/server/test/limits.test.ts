import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { CommandError, emptyDoc } from '@chatdraw/core'
import { Limits } from '../src/modules/api/diagram/limit/limits.ts'
import { whoIs } from '../src/modules/api/diagram/limit/who.ts'
import { Limiter } from '../src/modules/common/limiter.ts'
import { fail, ok } from '../src/modules/common/result.ts'
import { keyIn, newKey } from '../src/modules/domain/diagram/model/share-key.ts'
import { WorkerDrawer } from '../src/modules/infra/drawing/worker-drawer.ts'

const drawer = new WorkerDrawer({ threads: 1, longest: 1500, most: 3 })
after(() => drawer.close())
const boxes = (n: number) => Array.from({ length: n }, (_, i) => ({ type: 'add_node', id: `n${i}`, label: `Table ${i}` }))
const edit = (changes: unknown[], spent = (_: number) => {}) => drawer.edit(emptyDoc({ template: 'cloud' }), [], 'edit_diagram', { diagram: '', request: 'draw', changes }, spent)

test('a limit starts again once its time has passed', () => {
  let now = 0
  const limiter = new Limiter(2, 1000, () => now)
  limiter.add('a')
  assert.equal(limiter.wait('a'), 0)
  limiter.add('a')
  assert.equal(limiter.wait('a'), 1000)
  assert.equal(limiter.wait('b'), 0)
  now = 1000
  assert.equal(limiter.wait('a'), 0)
  limiter.add('a')
  assert.equal(limiter.wait('a'), 0)
})

test('a link and its key are the same, and anything else is not looked up', async () => {
  const key = newKey()
  for (const link of [key, `https://draw.example/e/${key}`, ` http://localhost:8080/d/${key}/ `]) assert.equal(keyIn(link), key)
  for (const link of ['', 'made-up', `${key}a`, `https://draw.example/x/${key}`, `https://draw.example/e/${key}/more`, `${key.slice(1)}'`]) assert.equal(keyIn(link), undefined)

  const limits = new Limits()
  let looked = 0
  for (let i = 0; i < 100; i++) await limits.open('guesser', 'made-up', async () => ok(looked++))
  assert.equal(looked, 0)
  const look = async () => (looked++, fail('not_found'))
  assert.deepEqual(await limits.open('guesser', key, look), { ok: false, reason: 'slow_down' })
  // Someone else may share the address, and has a real link.
  assert.deepEqual(await limits.open('guesser', key, async () => ok('their diagram')), ok('their diagram'))
  assert.deepEqual(await limits.open('someone else', key, look), { ok: false, reason: 'not_found' })
})

test('everyone who uses Claude on the web shares a few addresses, so those may do more', async () => {
  const limits = new Limits()
  const made = (who: string) => {
    let n = 0
    while (!limits.created.wait(who) && n < 10_000) (limits.created.add(who), n++)
    return n
  }
  assert.equal(made('203.0.113.7'), 60)
  assert.equal(made('160.79.106.35'), 960)
  assert.equal(made('153.61.223.255'), 960)
  assert.equal(made('160.79.112.1'), 60)
  assert.equal(made('2001:db8:1:2'), 60)

  const pending = Array.from({ length: 6 }, (_, i) => limits.draw('160.79.106.35', `d${i}`, async () => ok('drawn')))
  assert.ok((await Promise.all(pending)).every((r) => r.ok))
})

test('time spent on one diagram stops only that diagram', async () => {
  const limits = new Limits()
  const draw = (who: string, diagram: string, took: number) =>
    limits.draw(who, diagram, async (spent) => {
      spent(took)
      return ok('drawn')
    })
  assert.ok((await draw('ann', 'menu', 10_000)).ok)
  assert.equal((await draw('ben', 'menu', 1)).ok, false)
  assert.ok((await draw('ann', 'kitchen', 10_000)).ok)
  assert.equal((await draw('ann', 'garden', 1)).ok, false)
  assert.ok((await draw('ben', 'garden', 1)).ok)
})

test('addresses of one home count as one', () => {
  const who = (ip: string) => whoIs({ ip, headers: {} })
  assert.equal(who('::ffff:203.0.113.7'), '203.0.113.7')
  assert.equal(who('2001:db8:1:2:3:4:5:6'), who('2001:db8:1:2::9'))
  assert.notEqual(who('2001:db8:1:2::9'), who('2001:db8:1:3::9'))
})

test('the address that a proxy writes only counts when it is expected', () => {
  const req = { ip: '10.0.0.1', headers: { 'x-real-ip': '203.0.113.7' } }
  assert.equal(whoIs(req, ''), '10.0.0.1')
  assert.equal(whoIs(req, 'x-real-ip'), '203.0.113.7')
  assert.equal(whoIs({ ...req, headers: {} }, 'x-real-ip'), '10.0.0.1')
})

test('a drawing that takes too long is stopped, and the next one still works', async () => {
  const tangled = [
    ...boxes(100),
    ...Array.from({ length: 1500 }, (_, i) => ({ type: 'connect', id: `e${i}`, from: `n${i % 100}`, to: `n${(i * 7 + 1 + Math.floor(i / 100)) % 100}` })).filter((c) => c.from !== c.to),
  ]
  let took = 0
  assert.deepEqual(await edit(tangled, (ms) => (took = ms)), { ok: false, reason: 'too_complex' })
  assert.ok(took >= 1400)
  const drawn = await edit(boxes(3))
  assert.ok(drawn.ok)
  assert.equal(Object.keys(drawn.value.doc.nodes).length, 3)
  const picture = await drawer.picture(drawn.value.doc, {})
  assert.ok(picture.ok && picture.value.startsWith('<svg'))
  await assert.rejects(edit([{ type: 'connect', from: 'nobody', to: 'nothing' }]), CommandError)
})

test('more than a few waiting drawings are turned away', async () => {
  const all = await Promise.all(Array.from({ length: 10 }, () => edit(boxes(3))))
  assert.equal(all.filter((r) => r.ok).length, 4)
  assert.ok(all.every((r) => r.ok || r.reason === 'crowded'))
})
