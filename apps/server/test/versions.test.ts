import assert from 'node:assert/strict'
import { after, mock, test } from 'node:test'
import { emptyDoc, type Actor, type Command } from '@chatdraw/core'
import { ChangeDiagramUseCase } from '../src/modules/api/diagram/usecase/change-diagram.usecase.ts'
import { Limits } from '../src/modules/api/diagram/limit/limits.ts'
import { Rooms } from '../src/modules/api/diagram/live/rooms.ts'
import { Diagram } from '../src/modules/domain/diagram/model/diagram.ts'
import { DiagramService } from '../src/modules/domain/diagram/service/diagram.service.ts'
import { KEPT_NAMED, KEPT_UNNAMED } from '../src/modules/domain/diagram/model/version.ts'
import { Versions } from '../src/modules/domain/diagram/service/versions.service.ts'
import { Usage } from '../src/modules/domain/usage/service/usage.service.ts'
import { WorkerDrawer } from '../src/modules/infra/drawing/worker-drawer.ts'
import { FakeRepository } from './fake-repository.ts'

const drawer = new WorkerDrawer()
after(() => drawer.close())
const ANN: Actor = { kind: 'human', id: 'ann', name: 'ann' }
const AI: Actor = { kind: 'agent', id: 'mcp', name: 'AI' }
const add = (id: string): Command => ({ type: 'add_node', id, label: id })

async function start() {
  const repository = new FakeRepository()
  const diagrams = new DiagramService(repository)
  const change = new ChangeDiagramUseCase(diagrams, drawer, new Limits(), new Rooms(repository), new Versions(repository), new Usage({ add: async () => {} }))
  const { keys, diagram } = await diagrams.create(emptyDoc(), new Date())
  const draw = (actor: Actor, id: string, options = {}) => change.run('here', keys.edit, actor, ({ doc }, spent) => drawer.submit(doc, [add(id)], actor, spent), options)
  /** Why each version was kept and what is in it, the oldest first */
  const kept = async () => {
    const all = (await repository.versions(diagram.id)).toReversed()
    return Promise.all(all.map(async ({ at, why }) => `${why}: ${Object.keys((await repository.version(diagram.id, at))!.nodes).join(' ')}`))
  }
  return { repository, draw, kept }
}

test('a version is kept before new work and before each request to an AI', async () => {
  mock.timers.enable({ apis: ['Date'], now: 1_000_000_000_000 })
  try {
    const { draw, kept } = await start()
    // An empty diagram is not worth keeping.
    await draw(ANN, 'menu')
    mock.timers.tick(60_000)
    await draw(ANN, 'oven')
    assert.deepEqual(await kept(), [])
    await draw(AI, 'garden', { request: 'Add a garden' })
    mock.timers.tick(1000)
    await draw(AI, 'bench', { request: 'Add a garden' })
    assert.deepEqual(await kept(), ['ai: menu oven'])
    mock.timers.tick(10 * 60_000)
    await draw(ANN, 'till')
    assert.deepEqual(await kept(), ['ai: menu oven', 'pause: menu oven garden bench'])
    await draw(ANN, 'door', { why: 'restore' })
    assert.equal((await kept()).at(-1), 'restore: menu oven garden bench till')
  } finally {
    mock.timers.reset()
  }
})

test('old versions make room, but not the ones with a name', async () => {
  const repository = new FakeRepository()
  const versions = new Versions(repository)
  const { doc } = await drawer.submit(emptyDoc(), [add('menu')], ANN, () => {}).then((r) => (assert.ok(r.ok), r.value))
  const at = (revision: number) => Diagram.reconstruct({ id: 'cafe', doc, revision, expiresAt: new Date(revision * 1000 + 1e12) })
  const named = { name: 'Opening day', now: new Date(5) }
  assert.ok((await versions.keep(at(0), 'named', named)).ok)
  for (let i = 0; i < KEPT_UNNAMED + 5; i++) {
    // The same revision again is not a new version.
    await versions.keep(at(i), 'pause')
    await versions.keep(at(i), 'pause')
  }
  const all = await repository.versions('cafe')
  assert.equal(all.length, KEPT_UNNAMED + 1)
  assert.equal(all.at(-1)!.name, 'Opening day')
  assert.equal(all[0]!.revision, KEPT_UNNAMED + 4)
  // At the same moment too, because two people may name it at once.
  for (let i = 1; i < KEPT_NAMED; i++) assert.ok((await versions.keep(at(0), 'named', named)).ok)
  assert.deepEqual(await versions.keep(at(0), 'named', named), { ok: false, reason: 'full' })
})

test('an AI finds an uploaded icon by its name, and the picture shows it', async () => {
  const id = 'mine:corner-cafe-12345678'
  const changes = [{ type: 'add_node', id: 'a', label: 'Cafe', icon: 'corner cafe' }]
  const input = { diagram: '', request: 'Draw', changes }
  const drawn = await drawer.edit(emptyDoc(), [id], 'edit_diagram', input, () => {})
  assert.ok(drawn.ok)
  assert.equal(drawn.value.doc.nodes['a']!.icon, id)
  const without = await drawer.edit(emptyDoc(), [], 'edit_diagram', input, () => {})
  assert.ok(without.ok && !without.value.doc.nodes['a']!.icon)
  const picture = await drawer.picture(drawn.value.doc, { [id]: '<svg id="corner"/>' })
  assert.ok(picture.ok && picture.value.includes(encodeURIComponent('<svg id="corner"/>')))
})
