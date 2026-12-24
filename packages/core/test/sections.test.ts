import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Session, buildScene, emptyDoc, docSchema, execute, groupBoxes, boxOf, routeEdges, type Command } from '../src/index.ts'
import { ai, me, pay, shop } from './helpers.ts'

const joinSets: Command[] = [
  { type: 'add_set', id: 'a', label: '고객' },
  { type: 'add_set', id: 'b', label: '주문' },
  { type: 'add_node', id: 'both', label: '둘 다', in: ['a', 'b'] },
]

const choose: Command[] = [
  { type: 'add_section', id: 'flow', label: '고르는 법', template: 'flowchart' },
  { type: 'add_node', id: 'q', label: '짝이 필요한가?', group: 'flow', shape: 'diamond' },
  { type: 'add_node', id: 'l', label: 'LEFT', group: 'flow' },
  { type: 'add_node', id: 'i', label: 'INNER', group: 'flow' },
  { type: 'connect', from: 'q', to: 'l', label: '예' },
  { type: 'connect', from: 'q', to: 'i', label: '아니요' },
]

test('한 장에 서로 다른 구조를 붙여도 섞이거나 겹치지 않는다', () => {
  const s = new Session(emptyDoc({ template: 'venn' }))
  s.submit(ai, joinSets)
  const first = s.doc.nodes
  const all: Command[] = [
    ...choose,
    { type: 'add_section', id: 'pay', label: '결제', template: 'sequence' },
    ...pay('pay'),
    { type: 'add_section', id: 'arch', label: '구조', template: 'web-service' },
    { type: 'add_node', id: 'web', label: 'Web', zone: 'client', group: 'arch' },
    { type: 'add_node', id: 'db', label: 'DB', zone: 'data', group: 'arch' },
    { type: 'connect', from: 'web', to: 'db' },
    { type: 'connect', from: 'l', to: 'web' },
  ]
  // 조금씩 그려도 한 번에 그린 것과 같다.
  let drafted = s.doc
  for (let i = 1; i <= all.length; i++) drafted = execute(s.doc, all.slice(0, i), ai)
  s.submit(ai, all)
  assert.deepEqual(drafted, s.doc)
  docSchema.parse(s.doc)
  for (const n of Object.values(first)) assert.equal(s.doc.nodes[n.id], n)
  const { flow, pay: seq, arch } = Object.fromEntries(groupBoxes(s.doc))
  const sets = boxOf({ ...s.doc.nodes['a']! })
  const boxes = [sets, boxOf(s.doc.nodes['b']!), flow!, seq!, arch!]
  boxes.forEach((a, i) => boxes.slice(Math.max(2, i + 1)).forEach((b) => assert.ok(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h)))
  assert.deepEqual(
    buildScene(s.doc)
      .shapes.filter((x) => x.kind === 'zone')
      .map((x) => x.id),
    ['zone:arch--client', 'zone:arch--data'],
  )
  assert.throws(() => execute(s.doc, [{ type: 'add_node', id: 'z', label: 'z', group: 'arch' }], ai), /zone/)

  // 사람이 손댄 구역은 다른 구역이 커져도 그대로 있다.
  s.submit(me, [{ type: 'move_node', id: 'q', x: s.doc.nodes['q']!.x + 10, y: s.doc.nodes['q']!.y }])
  const held = ['q', 'l', 'i'].map((id) => s.doc.nodes[id])
  s.submit(ai, [
    { type: 'add_node', id: 'api', label: 'API', zone: 'service', group: 'arch' },
    { type: 'connect', from: 'web', to: 'api' },
  ])
  held.forEach((n) => assert.equal(s.doc.nodes[n!.id], n))

  s.submit(ai, [{ type: 'remove', id: 'pay' }])
  assert.ok(!s.doc.nodes['user'] && s.doc.nodes['web'] && s.doc.nodes['q'])
  s.undo(ai)
  assert.ok(s.doc.nodes['user'])
  // 사람은 묶음만 푼다. 영역이 없는 곳으로 나온 것은 그 자리에 남는다.
  const at = s.doc.nodes['web']!
  s.submit(me, [{ type: 'remove', id: 'arch' }])
  assert.deepEqual([s.doc.nodes['web']!.x, s.doc.nodes['web']!.y, s.doc.nodes['web']!.zone], [at.x, at.y, undefined])
})

test('시퀀스의 메시지는 일어난 순서대로 놓이고 순서를 바꿀 수 있다', () => {
  const s = new Session(emptyDoc({ template: 'sequence' }))
  s.submit(ai, pay())
  const order = () => [...routeEdges(s.doc)].sort((a, b) => a[1][0]![1] - b[1][0]![1]).map(([id]) => id)
  assert.deepEqual(order(), ['user-shop', 'shop-card', 'card-shop', 'shop-shop', 'shop-user'])
  assert.ok(s.doc.nodes['user']!.x < s.doc.nodes['shop']!.x && s.doc.nodes['shop']!.x < s.doc.nodes['card']!.x)
  s.submit(ai, [{ type: 'connect', from: 'user', to: 'shop', label: '취소', after: null }])
  assert.equal(order()[0], 'user-shop-2')
  s.submit(me, [{ type: 'update_edge', id: 'user-shop-2', after: 'card-shop' }])
  assert.deepEqual(order().slice(2, 5), ['card-shop', 'user-shop-2', 'shop-shop'])
  assert.throws(() => execute(s.doc, [{ type: 'connect', from: 'user', to: 'shop', after: 'nope' }], ai), /does not exist/)
  const plain = new Session(emptyDoc({ template: 'web-service' }))
  plain.submit(ai, shop)
  assert.throws(() => execute(plain.doc, [{ type: 'connect', from: 'web', to: 'web' }], ai), /sequence/)
})

test('사람이 구역을 복사하면 그린 자리와 메시지 순서가 그대로 남는다', () => {
  const s = new Session(emptyDoc({ template: 'web-service' }))
  s.submit(me, [
    { type: 'add_section', id: 'copy', label: '사본', template: 'sequence' },
    { type: 'draw_node', id: 'a', label: 'A', x: 0, y: 500, group: 'copy' },
    { type: 'connect', id: 'self', from: 'a', to: 'a', label: '저장' },
  ])
  assert.equal(s.doc.edges['self']!.step, 0)
  assert.equal(s.doc.nodes['a']!.y, 500)
})
