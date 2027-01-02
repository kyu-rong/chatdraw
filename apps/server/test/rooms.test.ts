import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { applyPatches, emptyDoc, type Actor, type Command, type Doc, type ServerMessage } from '@chatdraw/core'
import { ChangeDiagramUseCase } from '../src/modules/api/diagram/usecase/change-diagram.usecase.ts'
import { Limits } from '../src/modules/api/diagram/limit/limits.ts'
import { Rooms } from '../src/modules/api/diagram/live/rooms.ts'
import { DiagramService } from '../src/modules/domain/diagram/service/diagram.service.ts'
import { KEPT_SAID, addSaid, withoutLinks, type Said } from '../src/modules/domain/diagram/model/said.ts'
import { Versions } from '../src/modules/domain/diagram/service/versions.service.ts'
import { Usage } from '../src/modules/domain/usage/service/usage.service.ts'
import { newKey, type Access } from '../src/modules/domain/diagram/model/share-key.ts'
import { WorkerDrawer } from '../src/modules/infra/drawing/worker-drawer.ts'
import { FakeRepository } from './fake-repository.ts'

const drawer = new WorkerDrawer()
after(() => drawer.close())
const AI: Actor = { kind: 'agent', id: 'mcp', name: 'AI' }
const add = (id: string): Command => ({ type: 'add_node', id, label: id })

/** A stored diagram, and pages that show it */
async function start() {
  const repository = new FakeRepository()
  const diagrams = new DiagramService(repository)
  const rooms = new Rooms(repository)
  const change = new ChangeDiagramUseCase(diagrams, drawer, new Limits(), rooms, new Versions(repository), new Usage({ add: async () => {} }))
  const { keys } = await diagrams.create(emptyDoc(), new Date())
  const stored = async () => {
    const opened = await diagrams.open(keys.view, 'view', new Date())
    assert.ok(opened.ok)
    return opened.value
  }
  async function page(name: string, access: Access = 'edit') {
    const diagram = await stored()
    const got: ServerMessage[] = []
    let doc: Doc | undefined
    let closed: boolean | undefined
    const actor: Actor = { kind: 'human', id: name, name }
    const send = (message: ServerMessage) => {
      got.push(message)
      if (message.type === 'welcome') doc = message.doc
      if (message.type === 'change') doc = applyPatches(doc!, message.patches)
    }
    rooms.join(rooms.open(diagram), { access, actor, send, close: (gone) => (closed = gone) })
    return {
      got,
      submit: (...commands: Command[]) => change.submit(name, keys.edit, actor, commands, name),
      step: (way: 'undo' | 'redo') => change.step(name, keys.edit, actor, way),
      boxes: () => Object.keys(doc!.nodes).toSorted(),
      closed: () => closed,
    }
  }
  const ask = (text: string, ...commands: Command[]) =>
    change.run('ai', keys.edit, AI, ({ doc }, spent) => drawer.edit(doc, [], 'edit_diagram', { diagram: '', request: text, changes: commands }, spent), {
      changing: true,
      request: text,
      after: (id, room, { steps }) => rooms.say(id, room, { text, reply: 'Done.', steps }),
    })
  return { page, ask, rooms, keys, change, stored: async () => Object.keys((await stored()).doc.nodes).toSorted(), id: (await stored()).id }
}

test('people and an AI change a diagram at once, and everyone ends up with what is stored', async () => {
  const { page, ask, stored } = await start()
  const [ann, ben, guest] = [await page('ann'), await page('ben'), await page('guest', 'view')]
  const done = await Promise.all([ann.submit(add('menu')), ben.submit(add('oven')), ask('Add a garden', add('garden')), ann.submit(add('till'))])
  assert.ok(done.every((r) => r.ok))
  for (const who of [ann, ben, guest]) assert.deepEqual(who.boxes(), ['garden', 'menu', 'oven', 'till'])
  assert.deepEqual(await stored(), ann.boxes())
})

test('undo takes back only the own work, and what an AI did', async () => {
  const { page, ask, stored } = await start()
  const [ann, ben] = [await page('ann'), await page('ben')]
  await ann.submit(add('menu'))
  await ben.submit(add('oven'))
  await ann.step('undo')
  assert.deepEqual(ben.boxes(), ['oven'])
  await ann.step('redo')
  assert.deepEqual(await stored(), ['menu', 'oven'])
  await ask('Add a garden', add('garden'))
  await ben.step('undo')
  assert.deepEqual(await stored(), ['menu', 'oven'])
})

test('what does not fit the diagram changes nothing', async () => {
  const { page, stored } = await start()
  const ann = await page('ann')
  await assert.rejects(ann.submit({ type: 'connect', from: 'nobody', to: 'nothing' }))
  assert.deepEqual(await stored(), [])
})

test('everyone sees that an AI is at work, but only those who may edit see what was asked', async () => {
  const { page, ask } = await start()
  const [ann, guest] = [await page('ann'), await page('guest', 'view')]
  await ask('Add a garden', add('garden'))
  await ask('Add a garden', add('bench'))
  assert.equal(guest.got.filter((m) => m.type === 'drawing').length, 2)
  const late = await page('late')
  const chat = late.got.find((m) => m.type === 'chat')!
  assert.deepEqual(
    chat.items.map((item) => (item.role === 'tool' ? item.steps?.map((s) => s.text) : 'text' in item && item.text)),
    ['Add a garden', ['garden', 'bench'], 'Done.'],
  )
  assert.ok(ann.got.some((m) => m.type === 'chat' && m.items.length))
  for (const who of [guest, await page('later', 'view')]) assert.ok(!who.got.some((m) => m.type === 'chat'))
  // Nothing is on its way anymore.
  assert.ok(!late.got.some((m) => m.type === 'drawing'))
})

test('a new edit link sends away only those who came through the old one', async () => {
  const { page, rooms, id } = await start()
  const [ann, guest] = [await page('ann'), await page('guest', 'view')]
  rooms.closeEditors(id)
  assert.equal(ann.closed(), true)
  assert.equal(guest.closed(), undefined)
})

test('no link stays in what everyone can read', () => {
  const key = newKey()
  assert.equal(withoutLinks(`Add a garden to https://draw.example/e/${key} please`), 'Add a garden to please')
  assert.equal(withoutLinks(`In "http://localhost:8080/e/${key}": add a garden (${key})`), 'In add a garden ()')
  assert.equal(withoutLinks('See https://example.com/menu'), 'See https://example.com/menu')
})

test('a request in several calls stays one, and only the latest requests stay', () => {
  const said = (text: string): Said => ({ text, reply: '', steps: [] })
  let all: Said[] = []
  for (let i = 0; i < KEPT_SAID + 5; i++) all = addSaid(addSaid(all, said(`${i}`)), said(`${i}`))
  assert.equal(all.length, KEPT_SAID)
  assert.equal(all[0]!.text, '5')
})
