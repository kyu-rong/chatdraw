import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NODE_W, Session, routeEdges, apart, groupBoxes, emptyDoc, docSchema, execute, flaws, boxOf, templates, sampleDoc, tangle, type Chosen, type Command, type Doc } from '../src/index.ts'
import { ai, cloud, groupsFit, me, noOverlap, shop, web } from './helpers.ts'

test('places nodes in zone order without overlap', () => {
  const s = web()
  s.submit(ai, shop)
  const { web: w, api, worker, pg } = s.doc.nodes
  assert.ok(w!.x < api!.x && api!.x < pg!.x)
  assert.equal(api!.x, worker!.x)
  noOverlap(s.doc)
})

test('a node moved by a person stays put when the AI adds elements', () => {
  const s = web()
  s.submit(ai, shop)
  s.submit(me, [{ type: 'update_node', id: 'api', x: 333, y: -210 }])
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

test('a workflow is split into lanes and its process flows from left to right', () => {
  const doc = execute(
    emptyDoc({ template: 'workflow' }),
    [
      { type: 'add_node', id: 'buyer', label: 'Buyer', zone: 'actor' },
      { type: 'add_node', id: 'order', label: 'Order', zone: 'process' },
      { type: 'add_node', id: 'pay', label: 'Payment', zone: 'process' },
      { type: 'add_node', id: 'receipt', label: 'Receipt', zone: 'output' },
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

test('nested groups follow the flow and never wrap nodes of others', () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(ai, cloud)
  const n = s.doc.nodes
  const along = (axis: 'x' | 'y') => n['user']![axis] < n['lb']![axis] && n['lb']![axis] < n['app']![axis] && n['app']![axis] < n['db']![axis]
  assert.ok(along('x') || along('y'))
  noOverlap(s.doc)
  groupsFit(s.doc)
  // Drawing in parts gives the same result as drawing at once.
  const parts = new Session(emptyDoc({ template: 'cloud' }))
  for (const c of cloud) parts.submit(ai, [c])
  assert.deepEqual(parts.doc, s.doc)
})

test("after a person's edit, only new nodes are placed, even with groups", () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(ai, cloud)
  s.submit(me, [{ type: 'update_node', id: 'user', x: s.doc.nodes['user']!.x, y: s.doc.nodes['user']!.y - 90 }])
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

test('outputs that branch in a lane stack vertically instead of growing sideways', () => {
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

test('the order within a lane keeps arrows from crossing', () => {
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

test('the preview example of every structure really draws', () => {
  for (const t of Object.values(templates)) {
    const doc = sampleDoc(t.id)
    const circles = t.flow === 'sets' ? t.sample.groups!.length : 0
    assert.equal(Object.keys(doc.nodes).length, t.sample.nodes.length + circles)
    if (!circles) noOverlap(doc)
  }
})

test('a flow with many steps runs in the direction that appears larger on screen', () => {
  const chain = (n: number) =>
    execute(
      emptyDoc({ template: 'cloud' }),
      Array.from({ length: n }, (_, i): Command[] => [{ type: 'add_node', id: `n${i}`, label: 'N' }, ...(i ? [{ type: 'connect', from: `n${i - 1}`, to: `n${i}` } as Command] : [])]).flat(),
      ai,
    ).nodes
  assert.ok(chain(3)['n2']!.x > chain(3)['n0']!.x)
  assert.equal(chain(7)['n6']!.x, chain(7)['n0']!.x)
})

test('inserting between two adjacent nodes keeps arrows forward and leaves nodes moved by a person alone', () => {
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
    s.submit(me, [{ type: 'update_node', id, x: s.doc.nodes[id]!.x + 20, y: s.doc.nodes[id]!.y + 60 }])
    const before = s.doc.nodes
    s.submit(ai, [
      { type: 'add_node', id: 'redis', label: 'Redis', group: 'aws' },
      { type: 'connect', from: 'app', to: 'redis' },
      { type: 'connect', from: 'redis', to: 'db' },
      { type: 'remove', id: 'app-db' },
    ])
    const { app, redis, db } = s.doc.nodes
    for (const same of ['user', 'app', 'pay', id]) assert.deepEqual(s.doc.nodes[same], before[same])
    if (!pinNext) assert.ok(app!.x + NODE_W <= redis!.x && redis!.x + NODE_W <= db!.x, 'order App → Redis → DB')
    noOverlap(s.doc)
  }
})

test('after drawing, widens the spacing so that no arrow is hidden by a border and no label by a box', () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(ai, [
    { type: 'add_group', id: 'aws', label: 'AWS' },
    ...['api', 'queue', 'worker', 'db'].map((id): Command => ({ type: 'add_node', id, label: id, group: 'aws' })),
    { type: 'add_node', id: 'pg', label: 'Payment provider' },
    ...[
      ['api', 'queue'],
      ['queue', 'worker'],
      ['worker', 'db'],
      ['worker', 'pg'],
    ].map(([from, to]): Command => ({ type: 'connect', from: from!, to: to!, label: 'Pay request' })),
  ])
  assert.equal(flaws(s.doc), 0)

  const flow = new Session(emptyDoc({ template: 'workflow' }))
  flow.submit(ai, [
    ...['actor', 'process', 'output'].flatMap((zone) => [0, 1, 2, 3].map((i): Command => ({ type: 'add_node', id: `${zone}${i}`, label: `${zone} ${i}`, zone }))),
    ...[0, 1, 2, 3].flatMap((i): Command[] => [
      { type: 'connect', from: `actor${i}`, to: `process${i}`, label: 'Set up equipment' },
      { type: 'connect', from: `process${i}`, to: `output${i}`, label: 'Confirmed' },
    ]),
    ...[0, 1, 2].map((i): Command => ({ type: 'connect', from: `process${i}`, to: `process${i + 1}` })),
  ])
  assert.equal(flaws(flow.doc), 0)
  noOverlap(flow.doc)
})

test('layout does not fail when every node is removed', () => {
  const s = new Session(emptyDoc({ template: 'workflow' }))
  s.submit(ai, [{ type: 'add_node', id: 'a', label: 'A', zone: 'actor' }])
  s.submit(ai, [{ type: 'remove', id: 'a' }])
  assert.deepEqual(s.doc.nodes, {})
})

test('a flowchart runs downward, and arrows going back do not cross other shapes', () => {
  const node = (id: string, shape?: 'pill' | 'diamond'): Command => ({ type: 'add_node', id, label: 'Are the details right?', ...(shape && { shape }) })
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
    link('ok', 'home', 'Yes'),
    link('ok', 'many', 'No'),
    link('many', 'lock', 'Yes'),
    link('many', 'forgot', 'No'),
    link('forgot', 'mail', 'Yes'),
    link('forgot', 'in', 'No'),
    link('home', 'e'),
    link('lock', 'e2'),
    link('mail', 'e2'),
  ]
  const s = new Session(emptyDoc({ template: 'flowchart' }))
  s.submit(ai, changes)
  assert.ok(s.doc.nodes['s']!.y < s.doc.nodes['in']!.y && s.doc.nodes['in']!.y < s.doc.nodes['ok']!.y)
  assert.equal(flaws(s.doc), 0)
  docSchema.parse(s.doc)
  // A diamond added after a person's edit does not overlap anything either.
  s.submit(me, [{ type: 'update_node', id: 'e', x: 900, y: 900 }])
  s.submit(ai, [node('more', 'diamond'), link('home', 'more')])
  const more = boxOf(s.doc.nodes['more']!)
  for (const n of Object.values(s.doc.nodes)) {
    const b = boxOf(n)
    assert.ok(n.id === 'more' || more.x >= b.x + b.w || b.x >= more.x + more.w || more.y >= b.y + b.h || b.y >= more.y + more.h, n.id)
  }
})

test('a drawing flows the same way as its outline, even when its words would turn it', () => {
  const groups = ['cloud', 'seoul', 'tokyo'].map((id, i): Command => ({ type: 'add_group', id, label: id, ...(i && { parent: 'cloud' }) }))
  const boxes = ['seoul', 'tokyo'].flatMap((group) => ['api', 'db', 'cache'].map((name) => ({ group, id: `${group}-${name}` })))
  const draw = (label: string, note: string, chosen?: Chosen) =>
    execute(
      emptyDoc({ template: 'cloud' }),
      [
        ...groups,
        ...boxes.map((b): Command => ({ type: 'add_node', ...b, label, note })),
        ...['seoul', 'tokyo'].flatMap((g) => ['db', 'cache'].map((to): Command => ({ type: 'connect', from: `${g}-api`, to: `${g}-${to}`, label: note }))),
      ],
      ai,
      chosen,
    )
  const order = (doc: Doc) =>
    boxes.flatMap((a) => boxes.map((b) => [Math.sign(Math.round((doc.nodes[a.id]!.x - doc.nodes[b.id]!.x) / 60)), Math.sign(Math.round((doc.nodes[a.id]!.y - doc.nodes[b.id]!.y) / 40))]))
  const chosen: Chosen = new Map()
  const outline = draw('Service name', 'What this one does', chosen)
  assert.deepEqual(order(draw('A much longer service name', 'It keeps every order that was ever made', chosen)), order(outline))
})

test('groups in neighboring rows and columns of the grid do not touch, and rows stay straight', () => {
  const at = (id: string, col: number, row: number, group?: string): Command => ({ type: 'add_node', id, label: id, cell: { col, row }, ...(group && { group }) })
  const groups = ['one', 'two', 'three'].map((id): Command => ({ type: 'add_group', id, label: id }))
  const boxes = [at('hub', 0, 1), at('a', 1, 0, 'one'), at('b', 2, 0, 'one'), at('c', 1, 1, 'two'), at('d', 2, 1, 'two'), at('e', 1, 2, 'three'), at('below', 1, 3), at('beside', 3, 1)]
  const doc = execute(emptyDoc({ template: 'free' }), [...groups, ...boxes], ai)
  const frames = [...groupBoxes(doc)]
  for (const [id, frame] of frames) {
    for (const [other, box] of frames) assert.ok(id === other || apart(frame, box), `${id} and ${other}`)
    for (const n of Object.values(doc.nodes)) assert.ok(n.group === id || apart(frame, boxOf(n)), `${id} and ${n.id}`)
  }
  for (const [a, b] of [
    ['a', 'b'],
    ['c', 'd'],
    ['hub', 'c'],
    ['c', 'beside'],
  ] as const)
    assert.equal(doc.nodes[a]!.y, doc.nodes[b]!.y)
})

test('a box never ends up inside the border of a group that it does not belong to', () => {
  const dishes = ['soup', 'salad', 'pasta', 'fish', 'cake']
  const figure: Command[] = [
    { type: 'add_node', id: 'guest', label: 'Guest', cell: { col: 0, row: 1 } },
    { type: 'add_node', id: 'waiter', label: 'Waiter', cell: { col: 1, row: 1 } },
    { type: 'add_node', id: 'supplier', label: 'Supplier', cell: { col: 0, row: 2 } },
    { type: 'connect', from: 'guest', to: 'waiter' },
    { type: 'connect', from: 'supplier', to: 'waiter' },
  ]
  const group = (cell: (i: number) => object): Command[] => [
    { type: 'add_group', id: 'dishes', label: '5 dishes' },
    ...dishes.map((id, i): Command => ({ type: 'add_node', id, label: id, group: 'dishes', ...cell(i) })),
    { type: 'connect', from: 'waiter', to: 'dishes' },
  ]
  const outside = (doc: Doc) => {
    noOverlap(doc)
    const border = groupBoxes(doc).get('dishes')!
    for (const id of ['guest', 'waiter', 'supplier']) assert.ok(apart(boxOf(doc.nodes[id]!), border), `${id} is inside`)
  }
  for (const cell of [() => ({}), (i: number) => ({ cell: { col: 0, row: i } })]) {
    const s = new Session(emptyDoc({ template: 'free' }))
    s.submit(ai, figure)
    s.submit(ai, group(cell))
    outside(s.doc)
    // The gap that the others left is closed.
    const ys = dishes.map((id) => s.doc.nodes[id]!.y).sort((a, b) => a - b)
    assert.ok(ys.every((y, i) => !i || y - ys[i - 1]! <= 112))
  }
  // The others move instead when the group has a fixed place.
  const s = new Session(emptyDoc({ template: 'free' }))
  s.submit(ai, figure)
  s.submit(
    ai,
    group((i) => ({ x: 0, y: (i < 1 ? i : i + 2) * 112 })),
  )
  outside(s.doc)
  assert.deepEqual(
    dishes.map((id) => s.doc.nodes[id]!.y),
    [0, 336, 448, 560, 672],
  )
})

test('steps in a row are straight below each other, also after the paths of a decision meet again', () => {
  const steps = ['order', 'check', 'refuse', 'stock', 'cook', 'buy', 'pack', 'label', 'late', 'bike', 'car', 'deliver', 'done']
  const links = [
    'order check',
    'check refuse',
    'check stock',
    'stock cook',
    'stock buy',
    'cook pack',
    'buy pack',
    'pack label',
    'label late',
    'late bike',
    'late car',
    'bike deliver',
    'car deliver',
    'deliver done',
  ]
  const s = new Session(emptyDoc({ template: 'flowchart' }))
  s.submit(ai, [
    ...steps.map((id): Command => ({ type: 'add_node', id, label: id })),
    ...links.map((l): Command => ({ type: 'connect', id: l.replace(' ', '-'), from: l.split(' ')[0]!, to: l.split(' ')[1]! })),
  ])
  const routes = routeEdges(s.doc)
  for (const id of ['order-check', 'pack-label', 'label-late', 'deliver-done']) assert.equal(routes.get(id)!.length, 2, id)
})

test('a box straight below another does not hide an arrow that skips it', () => {
  const s = new Session(emptyDoc({ template: 'flowchart' }))
  const links = ['0 1', '0 2', '0 3', '3 4', '2 5', '2 6', '3 6', '4 7', '5 8', '0 8', '6 9', '7 10']
  s.submit(ai, [
    ...Array.from({ length: 11 }, (_, i): Command => ({ type: 'add_node', id: `n${i}`, label: `Step ${i}` })),
    ...links.map((l): Command => ({ type: 'connect', from: `n${l.split(' ')[0]}`, to: `n${l.split(' ')[1]}` })),
  ])
  assert.equal(flaws(s.doc), 0)
})

test('an arrow that goes back to an earlier step does not cross others for a straighter chain', () => {
  const s = new Session(emptyDoc({ template: 'flowchart' }))
  const links = ['open find', 'find free', 'free card', 'free wait', 'wait find', 'card lend', 'card make', 'make lend', 'lend end']
  s.submit(ai, [
    ...['open', 'find', 'free', 'wait', 'card', 'make', 'lend', 'end'].map((id): Command => ({ type: 'add_node', id, label: id, ...((id === 'free' || id === 'card') && { shape: 'diamond' }) })),
    ...links.map((l): Command => ({ type: 'connect', id: l.replace(' ', '-'), from: l.split(' ')[0]!, to: l.split(' ')[1]! })),
  ])
  assert.equal(routeEdges(s.doc).get('wait-find')!.length, 4)
})
