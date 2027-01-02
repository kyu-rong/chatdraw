import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Session, emptyDoc, type Doc } from '@chatdraw/core'
import { ok } from '../src/modules/common/result.ts'
import { DiagramService } from '../src/modules/domain/diagram/service/diagram.service.ts'
import { KEPT_DAYS, MAX_BOXES } from '../src/modules/domain/diagram/model/diagram.ts'
import { FakeRepository } from './fake-repository.ts'

const now = new Date('2026-01-01T00:00:00Z')
const later = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000)
const add =
  (...ids: string[]) =>
  async ({ doc }: { doc: Doc }) => {
    const session = new Session(doc)
    session.submit(
      { kind: 'agent', id: 'ai', name: 'AI' },
      ids.map((id) => ({ type: 'add_node', id, label: id })),
    )
    return ok({ doc: session.doc, answer: ids.length })
  }
const start = async () => {
  const service = new DiagramService(new FakeRepository())
  const { keys } = await service.create(emptyDoc(), now)
  const boxes = async (key = keys.view, at = now) => {
    const opened = await service.open(key, 'view', at)
    return opened.ok ? Object.keys(opened.value.doc.nodes) : opened.reason
  }
  return { service, keys, boxes }
}

test('the edit link draws, and the view link only shows it', async () => {
  const { service, keys, boxes } = await start()
  const drawn = await service.edit(keys.edit, now, add('guest'))
  assert.ok(drawn.ok && drawn.value.answer === 1 && drawn.value.change?.after.revision === 1)
  const read = await service.edit(keys.edit, now, async ({ doc }) => ok({ doc, answer: 'only looked' }))
  assert.ok(read.ok && !read.value.change)
  assert.deepEqual(await service.edit(keys.view, now, add('thief')), { ok: false, reason: 'view_only' })
  assert.deepEqual(await boxes(), ['guest'])
  assert.equal(await boxes('made-up'), 'not_found')
})

test('two edits at the same time are both kept', async () => {
  const { service, keys, boxes } = await start()
  const all = await Promise.all(['guest', 'waiter', 'kitchen'].map((id) => service.edit(keys.edit, now, add(id))))
  assert.ok(all.every((r) => r.ok))
  assert.deepEqual(((await boxes()) as string[]).toSorted(), ['guest', 'kitchen', 'waiter'])
})

test('a diagram stays for 30 days after its last change', async () => {
  const { service, keys, boxes } = await start()
  await service.edit(keys.edit, later(KEPT_DAYS - 1), add('guest'))
  assert.deepEqual(await boxes(keys.view, later(KEPT_DAYS + 1)), ['guest'])
  assert.equal(await service.deleteExpired(later(KEPT_DAYS + 1)), 0)
  assert.equal(await boxes(keys.view, later(2 * KEPT_DAYS)), 'not_found')
  assert.equal(await service.deleteExpired(later(2 * KEPT_DAYS)), 1)
})

test('a drawing that is too large is not saved', async () => {
  const { service, keys, boxes } = await start()
  const many = Array.from({ length: MAX_BOXES + 1 }, (_, i) => `box-${i}`)
  assert.deepEqual(await service.edit(keys.edit, now, add(...many)), { ok: false, reason: 'too_large' })
  assert.deepEqual(await boxes(), [])
})

test('a new edit link replaces the old one, and the view link stays', async () => {
  const { service, keys, boxes } = await start()
  assert.deepEqual(await service.renewEditKey(keys.view, now), { ok: false, reason: 'view_only' })
  // Whoever may edit can always hand out the view link, and the view link alone hands out nothing.
  assert.deepEqual(await service.viewKey(keys.edit, now), { ok: true, value: keys.view })
  assert.deepEqual(await service.viewKey(keys.view, now), { ok: false, reason: 'view_only' })
  const renewed = await service.renewEditKey(keys.edit, now)
  assert.ok(renewed.ok)
  const shared = await service.viewKey(renewed.value.key, now)
  assert.ok(shared.ok && shared.value !== keys.view)
  assert.deepEqual(await boxes(shared.value), [])
  assert.deepEqual(await service.edit(keys.edit, now, add('thief')), { ok: false, reason: 'not_found' })
  assert.ok((await service.edit(renewed.value.key, now, add('guest'))).ok)
  assert.deepEqual(await boxes(), ['guest'])
})
