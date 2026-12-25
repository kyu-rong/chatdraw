import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Session, agentCommandSchema, applyPatches, diff, emptyDoc, docSchema, execute, templates, type Actor, type Command } from '../src/index.ts'
import { ai, cloud, me, shop, web } from './helpers.ts'

const other: Actor = { kind: 'human', id: 'other', name: '동료' }

test('AI는 사람이 고정한 노드를 명시적 요청 없이 옮길 수 없다', () => {
  const s = web()
  s.submit(ai, shop)
  s.submit(me, [{ type: 'move_node', id: 'api', x: 0, y: 500 }])
  const place = { type: 'place_beside', id: 'api', anchor: 'pg', side: 'right' } as const
  assert.throws(() => s.submit(ai, [place]), /positioned by the user/)
  s.submit(ai, [{ ...place, overridePinned: true }])
  assert.equal(s.doc.nodes['api']!.y, s.doc.nodes['pg']!.y)
})

test('같은 요청의 여러 변경은 한 번에 취소되고 다시 실행된다', () => {
  const s = web()
  s.submit(me, [{ type: 'set_meta', title: '주문' }])
  const start = s.doc
  s.submit(ai, shop.slice(0, 4), { request: '주문 시스템 그려줘' })
  s.submit(ai, shop.slice(4), { request: '주문 시스템 그려줘' })
  const drawn = s.doc
  assert.ok(s.undo(me))
  assert.deepEqual(s.doc, start)
  assert.ok(s.redo(me))
  assert.deepEqual(s.doc, drawn)
})

test('실행 취소는 다른 사람의 작업을 건드리지 않는다', () => {
  const s = web()
  s.submit(ai, shop)
  s.submit(me, [{ type: 'update_node', id: 'api', label: '내 이름' }])
  s.submit(other, [{ type: 'update_node', id: 'api', label: '동료 이름' }])
  s.undo(me)
  assert.equal(s.doc.nodes['api']!.label, '동료 이름')
  const stranger: Actor = { kind: 'human', id: 'x', name: 'x' }
  const s2 = web()
  s2.submit(me, [{ type: 'draw_node', id: 'a', label: 'A', x: 0, y: 0 }])
  assert.equal(s2.undo(stranger), false)
})

test('추가를 취소하면 그 노드에 연결된 남의 선도 정리한다', () => {
  const s = web()
  s.submit(me, [{ type: 'draw_node', id: 'a', label: 'A', x: 0, y: 0 }])
  s.submit(other, [
    { type: 'draw_node', id: 'b', label: 'B', x: 400, y: 0 },
    { type: 'connect', from: 'a', to: 'b' },
  ])
  s.undo(me)
  assert.deepEqual(Object.keys(s.doc.nodes), ['b'])
  assert.deepEqual(s.doc.edges, {})
})

test('patch만 받은 클라이언트도 서버와 같은 문서를 갖는다', () => {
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

test('실패한 묶음은 아무것도 바꾸지 않고, 바뀌지 않은 노드는 같은 객체로 남는다', () => {
  const s = web()
  s.submit(ai, shop)
  const before = s.doc
  assert.throws(
    () =>
      s.submit(ai, [
        { type: 'update_node', id: 'api', label: 'X' },
        { type: 'remove', id: '없음' },
      ]),
    /changes\[1\]/,
  )
  assert.equal(s.doc, before)
  s.submit(me, [{ type: 'update_node', id: 'api', label: 'X' }])
  assert.equal(s.doc.nodes['pg'], before.nodes['pg'])
  assert.equal(diff(before, s.doc).length, 1)
})

test('AI에게는 좌표를 직접 다루는 명령이 보이지 않는다', () => {
  assert.equal(agentCommandSchema.safeParse({ type: 'move_node', id: 'a', x: 1, y: 1 }).success, false)
  assert.throws(() => execute(emptyDoc(), [{ type: 'draw_node', id: 'a', label: 'A', x: 1, y: 1 }], ai), /not available/)
})

test('그룹을 지우면 안의 노드는 바깥 그룹에 남고, 취소하면 돌아온다', () => {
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

test('사람이 고른 구조를 AI가 바꾸지 못한다', () => {
  const s = new Session(emptyDoc())
  s.submit(me, [{ type: 'set_template', template: 'cloud' }])
  assert.throws(() => s.submit(ai, [{ type: 'set_template', template: 'workflow' }]), /user chose/)
  s.submit(me, [{ type: 'set_template', template: 'workflow' }])
  assert.equal(s.doc.meta.template, 'workflow')
})

test('조금씩 그려도 한 번에 그린 것과 같고, 그 사이 사람이 고친 것은 남는다', () => {
  const ai: Actor = { kind: 'agent', id: 'ai', name: 'AI' }
  const me: Actor = { kind: 'human', id: 'me', name: '' }
  for (const [template, { sample, zones, flow }] of Object.entries(templates)) {
    const start = emptyDoc({ template })
    const at = (where?: string) => (!where ? {} : zones.length ? { zone: where } : { group: where })
    const changes: Command[] = [
      ...(sample.groups ?? []).map(([id, parent]): Command => ({ type: flow === 'sets' ? 'add_set' : 'add_group', id, label: id, ...(parent && { parent }) })),
      ...sample.nodes.map(([id, where, shape]): Command => ({ type: 'add_node', id, label: id, ...at(where), ...(shape && { shape }) })),
      ...(flow === 'sets' ? [['a'], ['a', 'b'], ['a', 'b', 'c']].map((sets, i): Command => ({ type: 'add_node', id: `i${i}`, label: `항목 ${i}`, in: sets })) : []),
      ...sample.links.map(([from, to]): Command => ({ type: 'connect', from, to })),
    ]
    const live = new Session(start)
    const draft = live.draft(ai, 'r')
    changes.forEach((_, i) => assert.ok(draft.update(changes.slice(0, i + 1))))
    assert.deepEqual(live.doc, execute(start, changes, ai), template)

    const first = sample.nodes[0]?.[0] ?? 'a'
    live.submit(me, [{ type: 'move_node', id: first, x: 5000, y: 5000 }])
    draft.update(changes)
    assert.equal(live.doc.nodes[first]!.x, 5000)
    live.submit(me, [{ type: 'remove', id: first }])
    draft.update(changes)
    assert.ok(!live.doc.nodes[first] && Object.values(live.doc.edges).every((e) => e.from !== first && e.to !== first))
    draft.discard()
    assert.deepEqual(live.doc, start)
  }
})

test('AI는 상자 바탕을 팔레트의 색으로 칠하고 지우며, 그 밖의 꾸밈은 바꾸지 못한다', () => {
  const s = new Session(emptyDoc())
  s.submit(ai, [{ type: 'add_node', id: 'pay', label: 'Stripe', fill: 'blue' }])
  assert.equal(s.doc.nodes['pay']!.fill, 'blue')
  s.submit(ai, [{ type: 'update_node', id: 'pay', fill: null }])
  assert.equal(s.doc.nodes['pay']!.fill, undefined)
  const parses = (command: object) => agentCommandSchema.safeParse(command).success
  assert.ok(!parses({ type: 'add_node', id: 'a', label: 'A', fill: '#ff00ff' }))
  assert.ok(!parses({ type: 'style', id: 'pay', stroke: 'red' }))
})
