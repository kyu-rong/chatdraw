import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Session, boxOf, buildScene, columnOf, crossesOwn, docSchema, emptyDoc, routeEdges, sizeOf, type Command } from '../src/index.ts'
import { ai, me } from './helpers.ts'

const store: Command[] = [
  { type: 'add_node', id: 'users', label: 'users', note: 'Members', columns: ['id bigint PK', 'email varchar(255) UK', 'name varchar(50)', 'created_at timestamp'] },
  { type: 'add_node', id: 'orders', label: 'orders', note: 'Order', columns: ['id bigint PK', 'user_id bigint FK', 'status varchar(20)'] },
  { type: 'add_node', id: 'products', label: 'products', columns: ['id bigint PK', 'name varchar(100)', 'price integer', 'stock integer', 'category_id bigint FK', 'created_at timestamp'] },
  { type: 'add_node', id: 'items', label: 'order_items', columns: ['order_id bigint PK, FK', 'product_id bigint PK,FK', 'quantity integer'] },
  { type: 'add_node', id: 'pay', label: 'payments', columns: ['id bigint PK', 'order_id bigint FK UK'] },
  { type: 'connect', from: 'users', to: 'orders' },
  { type: 'connect', from: 'orders', to: 'items', relation: '1:N' },
  { type: 'connect', from: 'products', to: 'items' },
  { type: 'connect', from: 'orders', to: 'pay', relation: '1:1' },
  { type: 'connect', id: 'self', from: 'users', to: 'users' },
]

test('reads a column line as name, type and keys', () => {
  assert.deepEqual(columnOf('order_id bigint PK, FK'), { name: 'order_id', type: 'bigint', keys: 'PK FK' })
  assert.deepEqual(columnOf(' price numeric(10, 2) '), { name: 'price', type: 'numeric(10, 2)', keys: '' })
  assert.deepEqual(columnOf('id'), { name: 'id', type: '', keys: '' })
})

test('a table grows with its columns without overlap, and arrows keep their relation', () => {
  const session = new Session(emptyDoc({ template: 'erd' }))
  session.submit(ai, store)
  const nodes = Object.values(session.doc.nodes)
  for (const a of nodes)
    for (const b of nodes) {
      const [p, q] = [sizeOf(a), sizeOf(b)]
      if (a.id < b.id) assert.ok(a.x + p.w <= b.x || b.x + q.w <= a.x || a.y + p.h <= b.y || b.y + q.h <= a.y, `${a.id}, ${b.id}`)
    }
  assert.equal(session.doc.edges['users-orders']!.relation, '1:N')
  assert.equal(session.doc.edges['orders-pay']!.relation, '1:1')
  assert.deepEqual(docSchema.parse(JSON.parse(JSON.stringify(session.doc))), session.doc)

  const { y } = session.doc.nodes['users']!
  assert.ok(
    routeEdges(session.doc)
      .get('self')!
      .some((p) => p[1] < y),
  )
  assert.throws(
    () =>
      new Session(emptyDoc()).submit(ai, [
        { type: 'add_node', id: 'a', label: 'a' },
        { type: 'connect', from: 'a', to: 'a' },
      ]),
    /Self connections/,
  )

  const before = sizeOf(session.doc.nodes['pay']!)
  session.submit(me, [{ type: 'update_node', id: 'pay', columns: ['id bigint PK', 'order_id bigint FK', 'amount integer', 'a_very_long_column_name_for_width varchar(255)'] }])
  const after = sizeOf(session.doc.nodes['pay']!)
  assert.ok(after.h > before.h && after.w > before.w)
  const texts = buildScene(session.doc).shapes.flatMap((s) => s.prims.flatMap((p) => (p.kind === 'text' ? [p.text] : [])))
  for (const text of ['orders', 'Order', 'user_id', 'varchar(255)', 'PK FK']) assert.ok(texts.includes(text), text)
})

test('adding columns pushes the table below, and leaves alone what it does not reach', () => {
  const session = new Session(emptyDoc({ template: 'erd' }))
  const at = (id: string, x: number, y: number): Command => ({ type: 'draw_node', id, label: id, x, y, columns: ['id bigint PK'] })
  session.submit(me, [at('a', 0, 0), at('b', 20, 100), at('c', 0, 200), at('far', 900, 100), at('low', 0, 900)])
  session.submit(me, [{ type: 'update_node', id: 'a', columns: Array.from({ length: 8 }, (_, i) => `c${i} int`) }])
  const { a, b, c, far, low } = session.doc.nodes
  assert.ok(b!.y >= a!.y + sizeOf(a!).h && c!.y >= b!.y + sizeOf(b!).h)
  assert.deepEqual([a!.y, far!.y, low!.y], [0, 100, 900])
})

test('an arrow goes around a shape in between even when it is blocked above and below', () => {
  const session = new Session(emptyDoc())
  session.submit(me, [
    ...Object.entries({
      users: [21, 271, 220, 176],
      categories: [0, 16, 263, 124],
      carts: [385, 263, 197, 98],
      coupons: [10, 487, 242, 150],
      orders: [704, 432, 249, 202],
      reviews: [718, 190, 220, 202],
    }).map(([id, [x, y, w, h]]): Command => ({ type: 'draw_node', id, label: id, x: x!, y: y!, w: w!, h: h! })),
    { type: 'connect', id: 'e', from: 'users', to: 'reviews' },
  ])
  const points = routeEdges(session.doc).get('e')!
  assert.ok(!crossesOwn(points, [boxOf(session.doc.nodes['carts']!)]), JSON.stringify(points))
})

test('the AI can use columns only in a database design', () => {
  const session = new Session(emptyDoc())
  assert.throws(() => session.submit(ai, [{ type: 'add_node', id: 'a', label: 'a', columns: ['id'] }]), /erd template/)
})
