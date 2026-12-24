import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NODE_W, Session, emptyDoc, docSchema, execute, flaws, boxOf, templates, sampleDoc, tangle, type Command } from '../src/index.ts'
import { ai, cloud, groupsFit, me, noOverlap, shop, web } from './helpers.ts'

test('영역 순서대로 겹치지 않게 배치한다', () => {
  const s = web()
  s.submit(ai, shop)
  const { web: w, api, worker, pg } = s.doc.nodes
  assert.ok(w!.x < api!.x && api!.x < pg!.x)
  assert.equal(api!.x, worker!.x)
  noOverlap(s.doc)
})

test('사람이 옮긴 노드는 AI가 요소를 추가해도 그대로 있다', () => {
  const s = web()
  s.submit(ai, shop)
  s.submit(me, [{ type: 'move_node', id: 'api', x: 333, y: -210 }])
  const before = s.doc.nodes
  s.submit(ai, [
    { type: 'add_node', id: 'redis', label: 'Redis', zone: 'data' },
    { type: 'add_node', id: 'cdn', label: 'CDN', zone: 'edge' },
    { type: 'connect', from: 'api', to: 'redis' },
  ])
  assert.equal(s.doc.nodes['api'], before['api'])
  assert.equal(s.doc.nodes['redis']!.x, s.doc.nodes['pg']!.x)
  noOverlap(s.doc)
})

test('워크플로우는 레인으로 나뉘고 과정이 왼쪽에서 오른쪽으로 흐른다', () => {
  const doc = execute(
    emptyDoc({ template: 'workflow' }),
    [
      { type: 'add_node', id: 'buyer', label: '구매자', zone: 'actor' },
      { type: 'add_node', id: 'order', label: '주문', zone: 'process' },
      { type: 'add_node', id: 'pay', label: '결제', zone: 'process' },
      { type: 'add_node', id: 'receipt', label: '영수증', zone: 'output' },
      { type: 'connect', from: 'buyer', to: 'order' },
      { type: 'connect', from: 'order', to: 'pay' },
      { type: 'connect', from: 'pay', to: 'receipt' },
    ],
    ai,
  )
  const n = doc.nodes
  assert.ok(n['buyer']!.y < n['order']!.y && n['order']!.y < n['receipt']!.y)
  assert.equal(n['order']!.y, n['pay']!.y)
  assert.ok(n['order']!.x < n['pay']!.x)
  assert.equal(n['pay']!.x, n['receipt']!.x)
})

test('중첩 그룹은 흐름대로 놓이고, 남의 노드를 감싸지 않는다', () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(ai, cloud)
  const n = s.doc.nodes
  const along = (axis: 'x' | 'y') => n['user']![axis] < n['lb']![axis] && n['lb']![axis] < n['app']![axis] && n['app']![axis] < n['db']![axis]
  assert.ok(along('x') || along('y'))
  noOverlap(s.doc)
  groupsFit(s.doc)
  // 나눠서 그려도 한 번에 그린 것과 같다.
  const parts = new Session(emptyDoc({ template: 'cloud' }))
  for (const c of cloud) parts.submit(ai, [c])
  assert.deepEqual(parts.doc, s.doc)
})

test('사람이 손댄 뒤에는 그룹이 있어도 새 노드의 자리만 찾는다', () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(ai, cloud)
  s.submit(me, [{ type: 'move_node', id: 'user', x: s.doc.nodes['user']!.x, y: s.doc.nodes['user']!.y - 90 }])
  const before = s.doc.nodes
  s.submit(ai, [
    { type: 'add_node', id: 'cache', label: 'Redis', group: 'vpc' },
    { type: 'add_node', id: 'pay', label: 'Stripe' },
    { type: 'connect', from: 'app', to: 'cache' },
    { type: 'connect', from: 'app', to: 'pay' },
  ])
  for (const id of Object.keys(before)) assert.equal(s.doc.nodes[id], before[id])
  noOverlap(s.doc)
  groupsFit(s.doc)
})

test('레인에서 갈라지는 결과물은 옆으로 늘리지 않고 세로로 쌓는다', () => {
  const doc = execute(
    emptyDoc({ template: 'workflow' }),
    [
      { type: 'add_node', id: 'build', label: 'Build', zone: 'process' },
      ...['a', 'b', 'c'].flatMap((id): Command[] => [
        { type: 'add_node', id, label: id, zone: 'output' },
        { type: 'connect', from: 'build', to: id },
      ]),
    ],
    ai,
  )
  assert.equal(new Set(['a', 'b', 'c'].map((id) => doc.nodes[id]!.x)).size, 1)
  noOverlap(doc)
})

test('레인 안의 순서는 선이 서로 가로지르지 않게 정한다', () => {
  const doc = execute(
    emptyDoc({ template: 'workflow' }),
    [
      ...['a', 'b'].map((id): Command => ({ type: 'add_node', id, label: id, zone: 'process' })),
      ...['x', 'y'].map((id): Command => ({ type: 'add_node', id, label: id, zone: 'output' })),
      ...[
        ['a', 'y'],
        ['b', 'x'],
      ].map(([from, to]): Command => ({ type: 'connect', from: from!, to: to! })),
      { type: 'add_node', id: 'z', label: 'z', zone: 'process' },
      { type: 'connect', from: 'a', to: 'z' },
      { type: 'connect', from: 'b', to: 'z' },
    ],
    ai,
  )
  assert.ok(tangle(doc) < tangle({ ...doc, nodes: { ...doc.nodes, x: { ...doc.nodes['y']!, id: 'x' }, y: { ...doc.nodes['x']!, id: 'y' } } }))
})

test('모든 구조의 미리보기 예시가 실제로 그려진다', () => {
  for (const t of Object.values(templates)) {
    const doc = sampleDoc(t.id)
    const circles = t.flow === 'sets' ? t.sample.groups!.length : 0
    assert.equal(Object.keys(doc.nodes).length, t.sample.nodes.length + circles)
    if (!circles) noOverlap(doc)
  }
})

test('단계가 많으면 화면에 크게 보이는 방향으로 흐른다', () => {
  const chain = (n: number) =>
    execute(
      emptyDoc({ template: 'cloud' }),
      Array.from({ length: n }, (_, i): Command[] => [{ type: 'add_node', id: `n${i}`, label: 'N' }, ...(i ? [{ type: 'connect', from: `n${i - 1}`, to: `n${i}` } as Command] : [])]).flat(),
      ai,
    ).nodes
  assert.ok(chain(3)['n2']!.x > chain(3)['n0']!.x)
  assert.equal(chain(7)['n6']!.x, chain(7)['n0']!.x)
})

test('붙어 있는 두 노드 사이에 끼우면 화살표가 거꾸로 가지 않고, 사람이 옮긴 노드는 그대로 있다', () => {
  for (const pinNext of [false, true]) {
    const s = new Session(emptyDoc({ template: 'cloud' }))
    s.submit(ai, [
      { type: 'add_group', id: 'aws', label: 'AWS' },
      { type: 'add_node', id: 'user', label: 'User' },
      ...['app', 'pay', 'db', 'mail'].map((id): Command => ({ type: 'add_node', id, label: id, group: 'aws' })),
      ...[
        ['user', 'app'],
        ['app', 'pay'],
        ['app', 'db'],
        ['pay', 'mail'],
      ].map(([from, to]): Command => ({ type: 'connect', from: from!, to: to! })),
    ])
    const id = pinNext ? 'db' : 'mail'
    s.submit(me, [{ type: 'move_node', id, x: s.doc.nodes[id]!.x + 20, y: s.doc.nodes[id]!.y + 60 }])
    const before = s.doc.nodes
    s.submit(ai, [
      { type: 'add_node', id: 'redis', label: 'Redis', group: 'aws' },
      { type: 'connect', from: 'app', to: 'redis' },
      { type: 'connect', from: 'redis', to: 'db' },
      { type: 'remove', id: 'app-db' },
    ])
    const { app, redis, db } = s.doc.nodes
    for (const same of ['user', 'app', 'pay', id]) assert.deepEqual(s.doc.nodes[same], before[same])
    if (!pinNext) assert.ok(app!.x + NODE_W <= redis!.x && redis!.x + NODE_W <= db!.x, '앱 → Redis → DB 순서')
    noOverlap(s.doc)
  }
})

test('다 그린 뒤 화살표가 테두리에 묻히거나 이름이 상자에 가려지지 않게 간격을 고친다', () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(ai, [
    { type: 'add_group', id: 'aws', label: 'AWS' },
    ...['api', 'queue', 'worker', 'db'].map((id): Command => ({ type: 'add_node', id, label: id, group: 'aws' })),
    { type: 'add_node', id: 'pg', label: '결제사' },
    ...[
      ['api', 'queue'],
      ['queue', 'worker'],
      ['worker', 'db'],
      ['worker', 'pg'],
    ].map(([from, to]): Command => ({ type: 'connect', from: from!, to: to!, label: '결제 요청' })),
  ])
  assert.equal(flaws(s.doc), 0)

  const flow = new Session(emptyDoc({ template: 'workflow' }))
  flow.submit(ai, [
    ...['actor', 'process', 'output'].flatMap((zone) => [0, 1, 2, 3].map((i): Command => ({ type: 'add_node', id: `${zone}${i}`, label: `${zone} ${i}`, zone }))),
    ...[0, 1, 2, 3].flatMap((i): Command[] => [
      { type: 'connect', from: `actor${i}`, to: `process${i}`, label: '장비 지급과 설정 지원' },
      { type: 'connect', from: `process${i}`, to: `output${i}`, label: '확인 완료' },
    ]),
    ...[0, 1, 2].map((i): Command => ({ type: 'connect', from: `process${i}`, to: `process${i + 1}` })),
  ])
  assert.equal(flaws(flow.doc), 0)
  noOverlap(flow.doc)
})

test('노드를 모두 지워도 배치가 실패하지 않는다', () => {
  const s = new Session(emptyDoc({ template: 'workflow' }))
  s.submit(ai, [{ type: 'add_node', id: 'a', label: 'A', zone: 'actor' }])
  s.submit(ai, [{ type: 'remove', id: 'a' }])
  assert.deepEqual(s.doc.nodes, {})
})

test('플로우 차트는 아래로 흐르고, 되돌아가는 화살표가 다른 도형을 지나지 않는다', () => {
  const node = (id: string, shape?: 'pill' | 'diamond'): Command => ({ type: 'add_node', id, label: '정보가 맞는가?', ...(shape && { shape }) })
  const link = (from: string, to: string, label?: string): Command => ({ type: 'connect', from, to, ...(label && { label }) })
  const changes = [
    node('s', 'pill'),
    node('in'),
    node('ok', 'diamond'),
    node('home'),
    node('many', 'diamond'),
    node('lock'),
    node('forgot', 'diamond'),
    node('mail'),
    node('e', 'pill'),
    node('e2', 'pill'),
    link('s', 'in'),
    link('in', 'ok'),
    link('ok', 'home', '예'),
    link('ok', 'many', '아니요'),
    link('many', 'lock', '예'),
    link('many', 'forgot', '아니요'),
    link('forgot', 'mail', '예'),
    link('forgot', 'in', '아니요'),
    link('home', 'e'),
    link('lock', 'e2'),
    link('mail', 'e2'),
  ]
  const s = new Session(emptyDoc({ template: 'flowchart' }))
  s.submit(ai, changes)
  assert.ok(s.doc.nodes['s']!.y < s.doc.nodes['in']!.y && s.doc.nodes['in']!.y < s.doc.nodes['ok']!.y)
  assert.equal(flaws(s.doc), 0)
  docSchema.parse(s.doc)
  // 사람이 손댄 뒤에 넣은 마름모도 겹치지 않는다.
  s.submit(me, [{ type: 'move_node', id: 'e', x: 900, y: 900 }])
  s.submit(ai, [node('more', 'diamond'), link('home', 'more')])
  const more = boxOf(s.doc.nodes['more']!)
  for (const n of Object.values(s.doc.nodes)) {
    const b = boxOf(n)
    assert.ok(n.id === 'more' || more.x >= b.x + b.w || b.x >= more.x + more.w || more.y >= b.y + b.h || b.y >= more.y + more.h, n.id)
  }
  assert.throws(() => execute(emptyDoc({ template: 'cloud' }), [node('x', 'diamond')], ai), /flowchart/)
})
