import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Session, applyPatches, diff, emptyDoc, docSchema, execute, templates, type Actor, type Command } from '../src/index.ts'
import { ai, cloud, me, shop, web } from './helpers.ts'

const other: Actor = { kind: 'human', id: 'other', name: 'Peer' }

test('the AI cannot move a node pinned by a person without an explicit request', () => {
  const s = web()
  s.submit(ai, shop)
  s.submit(me, [{ type: 'update_node', id: 'api', x: 0, y: 500 }])
  const place = { type: 'place_beside', id: 'api', anchor: 'pg', side: 'right' } as const
  assert.throws(() => s.submit(ai, [place]), /positioned by the user/)
  s.submit(ai, [{ ...place, overridePinned: true }])
  assert.equal(s.doc.nodes['api']!.y, s.doc.nodes['pg']!.y)
})

test('several changes of one request are undone and redone in one step', () => {
  const s = web()
  s.submit(me, [{ type: 'set_meta', title: 'Order' }])
  const start = s.doc
  s.submit(ai, shop.slice(0, 4), { request: 'Draw an order system' })
  s.submit(ai, shop.slice(4), { request: 'Draw an order system' })
  const drawn = s.doc
  assert.ok(s.undo(me))
  assert.deepEqual(s.doc, start)
  assert.ok(s.redo(me))
  assert.deepEqual(s.doc, drawn)
})

test('undo does not touch the work of others', () => {
  const s = web()
  s.submit(ai, shop)
  s.submit(me, [{ type: 'update_node', id: 'api', label: 'My name' }])
  s.submit(other, [{ type: 'update_node', id: 'api', label: 'Their name' }])
  s.undo(me)
  assert.equal(s.doc.nodes['api']!.label, 'Their name')
  const stranger: Actor = { kind: 'human', id: 'x', name: 'x' }
  const s2 = web()
  s2.submit(me, [{ type: 'add_node', id: 'a', label: 'A', x: 0, y: 0 }])
  assert.equal(s2.undo(stranger), false)
})

test('undoing an addition also cleans up arrows that others connected to it', () => {
  const s = web()
  s.submit(me, [{ type: 'add_node', id: 'a', label: 'A', x: 0, y: 0 }])
  s.submit(other, [
    { type: 'add_node', id: 'b', label: 'B', x: 400, y: 0 },
    { type: 'connect', from: 'a', to: 'b' },
  ])
  s.undo(me)
  assert.deepEqual(Object.keys(s.doc.nodes), ['b'])
  assert.deepEqual(s.doc.edges, {})
})

test('a client that only receives patches ends up with the same document as the server', () => {
  const s = web()
  let replica = s.doc
  s.subscribe((c) => (replica = applyPatches(replica, JSON.parse(JSON.stringify(c.patches)))))
  s.submit(ai, shop)
  s.submit(me, [{ type: 'update_node', id: 'api', emphasis: true, icon: 'logos:redis' }])
  s.submit(me, [
    { type: 'update_node', id: 'api', emphasis: false, icon: null },
    { type: 'remove', id: 'web' },
  ])
  s.undo(me)
  assert.deepEqual(replica, s.doc)
})

test('a failed batch changes nothing, and unchanged nodes stay the same objects', () => {
  const s = web()
  s.submit(ai, shop)
  const before = s.doc
  assert.throws(
    () =>
      s.submit(ai, [
        { type: 'update_node', id: 'api', label: 'X' },
        { type: 'remove', id: 'missing' },
      ]),
    /changes\[1\]/,
  )
  assert.equal(s.doc, before)
  s.submit(me, [{ type: 'update_node', id: 'api', label: 'X' }])
  assert.equal(s.doc.nodes['pg'], before.nodes['pg'])
  assert.equal(diff(before, s.doc).length, 1)
})

test('people and the AI use the same commands', () => {
  const change = [
    { type: 'add_node', id: 'a', label: 'A', x: 10, y: 20, w: 200, h: 90, angle: 30 },
    { type: 'add_node', id: 'b', label: 'B', x: 400, y: 20 },
    { type: 'connect', id: 'e', from: 'a', to: 'b' },
    { type: 'update_node', id: 'a', stroke: '#ff0000', opacity: 50 },
    { type: 'update_edge', id: 'e', line: 'dotted', sides: { from: 't' } },
    { type: 'reorder', ids: ['a'], to: 'front' },
  ] as Command[]
  assert.deepEqual(execute(emptyDoc(), change, ai), execute(emptyDoc(), change, me))
})

test('the AI moves what a person placed only when told to', () => {
  const doc = execute(emptyDoc(), [{ type: 'add_node', id: 'a', label: 'A', x: 1, y: 1 }], me)
  assert.throws(() => execute(doc, [{ type: 'update_node', id: 'a', x: 5, y: 5 }], ai), /positioned by the user/)
  const moved = execute(doc, [{ type: 'update_node', id: 'a', x: 5, y: 5, overridePinned: true }], ai)
  assert.deepEqual([moved.nodes['a']!.x, moved.nodes['a']!.y], [5, 5])
  assert.equal(execute(doc, [{ type: 'update_node', id: 'a', label: 'B' }], ai).nodes['a']!.x, 1)
  assert.throws(() => execute(doc, [{ type: 'add_node', id: 'b', label: 'B', x: 1 }], ai), /both x and y/)
})

test('removing a group leaves its nodes in the outer group, and undo brings it back', () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(ai, cloud)
  const drawn = s.doc
  s.submit(me, [{ type: 'remove', id: 'vpc' }])
  assert.equal(s.doc.nodes['db']!.group, 'aws')
  s.undo(me)
  assert.deepEqual(s.doc, drawn)
  assert.deepEqual(docSchema.parse(JSON.parse(JSON.stringify(drawn))), drawn)
  assert.throws(() => s.submit(ai, [{ type: 'add_node', id: 'x', label: 'X', group: 'nope' }]), /Existing: aws, vpc/)
  assert.throws(() => web().submit(ai, [{ type: 'add_group', id: 'g', label: 'G' }]), /zones/)
})

test('the AI cannot change a structure chosen by a person', () => {
  const s = new Session(emptyDoc())
  s.submit(me, [{ type: 'set_template', template: 'cloud' }])
  assert.throws(() => s.submit(ai, [{ type: 'set_template', template: 'workflow' }]), /user chose/)
  s.submit(me, [{ type: 'set_template', template: 'workflow' }])
  assert.equal(s.doc.meta.template, 'workflow')
})

test('drawing little by little gives the same result as drawing at once, and keeps edits made by people meanwhile', () => {
  const ai: Actor = { kind: 'agent', id: 'ai', name: 'AI' }
  const me: Actor = { kind: 'human', id: 'me', name: '' }
  for (const [template, { sample, zones, flow }] of Object.entries(templates)) {
    const start = emptyDoc({ template })
    const at = (where?: string) => (!where ? {} : zones.length ? { zone: where } : { group: where })
    const changes: Command[] = [
      ...(sample.groups ?? []).map(([id, parent]): Command => ({ type: flow === 'sets' ? 'add_set' : 'add_group', id, label: id, ...(parent && { parent }) })),
      ...sample.nodes.map(([id, where, shape]): Command => ({ type: 'add_node', id, label: id, ...at(where), ...(shape && { shape }) })),
      ...(flow === 'sets' ? [['a'], ['a', 'b'], ['a', 'b', 'c']].map((sets, i): Command => ({ type: 'add_node', id: `i${i}`, label: `Item ${i}`, in: sets })) : []),
      ...sample.links.map(([from, to]): Command => ({ type: 'connect', from, to })),
    ]
    const live = new Session(start)
    const draft = live.draft(ai, 'r')
    for (const change of changes) {
      const before = live.doc.nodes
      assert.ok(draft.add(change))
      // Nothing that is already there moves until everything has arrived.
      for (const [id, { x, y }] of Object.entries(before)) assert.deepEqual([live.doc.nodes[id]!.x, live.doc.nodes[id]!.y], [x, y], `${template} ${id}`)
    }
    assert.ok(draft.finish(changes))
    assert.deepEqual(live.doc, execute(start, changes, ai), template)

    const first = sample.nodes[0]?.[0] ?? 'a'
    live.submit(me, [{ type: 'update_node', id: first, x: 5000, y: 5000 }])
    draft.finish(changes)
    assert.equal(live.doc.nodes[first]!.x, 5000)
    live.submit(me, [{ type: 'remove', id: first }])
    draft.finish(changes)
    assert.ok(!live.doc.nodes[first] && Object.values(live.doc.edges).every((e) => e.from !== first && e.to !== first))
    draft.discard()
    assert.deepEqual(live.doc, start)
  }
})

test('a color can be set and cleared', () => {
  const s = new Session(emptyDoc())
  s.submit(ai, [{ type: 'add_node', id: 'pay', label: 'Stripe', fill: 'blue' }])
  assert.equal(s.doc.nodes['pay']!.fill, 'blue')
  s.submit(ai, [{ type: 'update_node', id: 'pay', fill: null }])
  assert.equal(s.doc.nodes['pay']!.fill, undefined)
})
