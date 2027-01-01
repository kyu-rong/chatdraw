import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { emptyDoc } from '@chatdraw/core'
import { Diagram } from '../src/modules/domain/diagram/diagram.ts'
import type { DiagramRepository } from '../src/modules/domain/diagram/diagram.repository.ts'
import { hashOf, newKey } from '../src/modules/domain/diagram/share-key.ts'
import { connect } from '../src/modules/infra/database/database.ts'
import { PrismaDiagramRepository } from '../src/modules/infra/diagram/prisma-diagram.repository.ts'
import { FakeRepository } from './fake-repository.ts'

const url = process.env['DATABASE_URL']
const db = url ? connect(url) : undefined
after(() => db?.close())

// The other tests trust the fake one, so it has to behave like the real one.
const repositories: Record<string, DiagramRepository | undefined> = { fake: new FakeRepository(), postgres: db && new PrismaDiagramRepository(db) }

for (const [name, repository] of Object.entries(repositories)) {
  test(`${name}: stores, saves in order and deletes`, { skip: !repository && 'needs DATABASE_URL' }, async () => {
    // Long ago, so that deleting what expired by then leaves every real diagram in this database alone.
    const now = new Date(0)
    const hashes = { view: hashOf(newKey()), edit: hashOf(newKey()) }
    const first = Diagram.create(randomUUID(), emptyDoc({ title: 'Cafe' }), now)
    await repository!.create(first, hashes)
    assert.deepEqual(await repository!.findByHash(hashes.edit), { diagram: first, access: 'edit' })
    assert.equal((await repository!.findByHash(hashes.view))?.access, 'view')
    assert.equal(await repository!.findByHash(hashOf('made-up')), undefined)

    // Everyone starts from the same revision, so exactly one of them may win.
    for (let round = 0; round < 20; round++) {
      const { diagram } = (await repository!.findByHash(hashes.edit))!
      const rivals = Array.from({ length: 8 }, (_, i) => diagram.change(emptyDoc({ title: `${round}-${i}` }), now))
      const saved = await Promise.all(rivals.map(async (r) => r.ok && repository!.save(r.value)))
      assert.equal(saved.filter(Boolean).length, 1)
      assert.equal((await repository!.findByHash(hashes.edit))!.diagram.doc.meta.title, `${round}-${saved.indexOf(true)}`)
    }

    // Two people replace the same link at once.
    const [one, two] = [hashOf(newKey()), hashOf(newKey())]
    const replaced = await Promise.all([one, two].map((to) => repository!.replaceHash(hashes.edit, to)))
    assert.equal(replaced.filter(Boolean).length, 1)
    assert.equal(await repository!.findByHash(hashes.edit), undefined)
    hashes.edit = replaced[0] ? one : two
    assert.equal((await repository!.findByHash(hashes.edit))?.access, 'edit')

    assert.deepEqual(await repository!.said(first.id), [])
    for (const text of ['Draw a cafe', 'Add a garden']) {
      const said = [{ text, reply: 'Done.', steps: [{ type: 'add_node' as const, id: 'a', text: 'Cafe' }] }]
      await repository!.keepSaid(first.id, said)
      assert.deepEqual(await repository!.said(first.id), said)
    }

    const { diagram } = (await repository!.findByHash(hashes.edit))!
    assert.ok((await repository!.deleteExpired(diagram.expiresAt)) >= 1)
    assert.equal(await repository!.findByHash(hashes.edit), undefined)
  })
}
