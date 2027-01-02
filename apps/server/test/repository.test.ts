import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { emptyDoc } from '@chatdraw/core'
import { Diagram } from '../src/modules/domain/diagram/model/diagram.ts'
import type { DiagramRepository } from '../src/modules/domain/diagram/repository/diagram.repository.ts'
import { hashOf, newKey } from '../src/modules/domain/diagram/model/share-key.ts'
import { connect } from '../src/modules/infra/database/database.ts'
import { PrismaDiagramRepository } from '../src/modules/infra/database/repositories/prisma-diagram.repository.ts'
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

    const shared = hashOf(newKey())
    for (let i = 0; i < 2; i++) await repository!.addViewLink(first.id, shared)
    assert.equal((await repository!.findByHash(shared))?.access, 'view')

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

    const odd = [{ text: 'a\0b\ud83dc \\u0000 🍞', reply: '', steps: [] }]
    await repository!.keepSaid(first.id, odd)
    if (name === 'postgres') assert.equal((await repository!.said(first.id))[0]!.text, 'abc \\u0000 🍞')

    const doc = emptyDoc({ title: 'Opening day' })
    const versions = [
      { at: 3000, why: 'named' as const, name: 'Opening day', revision: 2, size: 20 },
      { at: 2000, why: 'ai' as const, revision: 1, size: 10 },
      { at: 1000, why: 'pause' as const, revision: 0, size: 5 },
    ]
    for (const version of versions) await repository!.addVersion(first.id, version, doc)
    assert.deepEqual(await repository!.versions(first.id), versions)
    assert.deepEqual(await repository!.version(first.id, 3000), doc)
    assert.equal(await repository!.version(first.id, 4000), undefined)
    await repository!.deleteVersions(first.id, [1000, 2000])
    assert.deepEqual(await repository!.versions(first.id), versions.slice(0, 1))

    const logo = { id: 'mine:logo-12345678', size: 6 }
    for (let i = 0; i < 2; i++) await repository!.addIcon(first.id, logo, '<svg/>')
    assert.deepEqual(await repository!.icons(first.id), [logo])
    assert.deepEqual(await repository!.svgs(first.id, [logo.id, 'mine:other']), { [logo.id]: '<svg/>' })
    assert.deepEqual(await repository!.icons(randomUUID()), [])

    const { diagram } = (await repository!.findByHash(hashes.edit))!
    assert.ok((await repository!.deleteExpired(diagram.expiresAt)) >= 1)
    assert.equal(await repository!.findByHash(hashes.edit), undefined)
  })
}
