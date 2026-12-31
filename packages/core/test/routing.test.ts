import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Grid, NODE_H, NODE_W, Session, apart, buildScene, emptyDoc, execute, groupBoxes, routeEdges, titleBoxes, widest, type Command, type Pt } from '../src/index.ts'
import { labelsOf } from '../src/routing/labels.ts'
import { ai, cloud, me, shop, web } from './helpers.ts'

test('changing the theme keeps the node positions', () => {
  const s = web()
  s.submit(ai, shop)
  const at = () =>
    buildScene(s.doc)
      .shapes.filter((x) => x.kind === 'node')
      .map((x) => [x.id, x.x, x.y])
  const clean = at()
  s.submit(me, [{ type: 'set_meta', theme: 'sketch' }])
  assert.deepEqual(at(), clean)
})

test('arrows do not pass through unrelated nodes', () => {
  const doc = execute(
    emptyDoc(),
    [
      { type: 'add_node', id: 'a', label: 'A', x: 0, y: 0 },
      { type: 'add_node', id: 'mid', label: 'M', x: 300, y: 0 },
      { type: 'add_node', id: 'b', label: 'B', x: 600, y: 0 },
      { type: 'connect', from: 'a', to: 'b' },
    ],
    me,
  )
  const points = routeEdges(doc).get('a-b')!
  points.slice(1).forEach(([x, y], i) => {
    const [px, py] = points[i]!
    const hit = Math.min(x, px) < 300 + NODE_W && Math.max(x, px) > 300 && Math.min(y, py) < NODE_H && Math.max(y, py) > 0
    assert.equal(hit, false)
  })
})

test('arrow labels cover neither nodes nor their own arrow', () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(
    ai,
    cloud.map((c) => (c.type === 'connect' ? { ...c, label: 'Forward request' } : c)),
  )
  const routes = routeEdges(s.doc)
  for (const shape of buildScene(s.doc).shapes.filter((x) => x.kind === 'edge')) {
    const back = shape.prims.find((p) => p.kind === 'path' && p.fill && !p.stroke) as { d: string }
    const [x, y, w, h] = back.d.match(/-?[\d.]+/g)!.map(Number) as [number, number, number, number]
    for (const n of Object.values(s.doc.nodes)) assert.ok(x >= n.x + NODE_W || x + w <= n.x || y >= n.y + NODE_H || y + h <= n.y, `${shape.id} covers ${n.id}`)
    routes
      .get(shape.id)!
      .slice(1)
      .forEach(([bx, by], i, rest) => {
        const [ax, ay] = i ? rest[i - 1]! : routes.get(shape.id)![0]!
        assert.ok(Math.max(ax, bx) <= x || Math.min(ax, bx) >= x + w || Math.max(ay, by) <= y || Math.min(ay, by) >= y + h, `${shape.id} covers itself`)
      })
  }
})

test('an arrow that skips a node in the same row goes around it', () => {
  const at = (id: string, y: number): Command => ({ type: 'add_node', id, label: id, x: 0, y })
  const doc = execute(emptyDoc(), [at('a', 0), at('b', 200), at('c', 400), { type: 'connect', from: 'a', to: 'c' }], me)
  const points = routeEdges(doc).get('a-c')!
  assert.ok(points.some(([x]) => x < 0 || x > NODE_W))
})

test('the spatial index finds the same things as a full scan, each of them once', () => {
  let seed = 5
  const random = (max: number) => ((seed = (seed * 48271) % 2147483647) % (max * 2)) - max
  const boxes = Array.from({ length: 300 }, (_, i) => {
    const [x, y] = [random(3000), random(3000)]
    return [x, y, x + Math.abs(random(900)), y + Math.abs(random(400)), i] as const
  })
  const grid = new Grid<number>()
  for (const [x0, y0, x1, y1, i] of boxes) grid.add(x0, y0, x1, y1, i)
  for (const [x0, y0, x1, y1] of boxes) {
    const found: number[] = []
    grid.near(x0, y0, x1, y1, (i) => void found.push(i))
    assert.deepEqual(
      found.sort((a, b) => a - b),
      boxes.filter((b) => b[0] <= x1 && b[2] >= x0 && b[1] <= y1 && b[3] >= y0).map((b) => b[4]),
    )
  }
})

test('arrows that go around stay clear of nested group borders and other arrows, and do not cross their own shapes', () => {
  const box = (id: string, y: number): Command => ({ type: 'add_node', id, label: id, x: 0, y })
  const lines = ['one', 'two', 'three']
  const drawn = execute(
    emptyDoc(),
    [
      { type: 'add_group', id: 'out', label: 'Outer' },
      { type: 'add_group', id: 'in', label: 'Inner', parent: 'out' },
      box('a', 0),
      box('b', 200),
      box('c', 400),
      ...lines.map((id): Command => ({ type: 'connect', id, from: 'a', to: 'c' })),
    ],
    me,
  )
  const doc = { ...drawn, nodes: Object.fromEntries(Object.values(drawn.nodes).map((n) => [n.id, { ...n, group: 'in' }])) }
  const frames = buildScene(doc).shapes.filter((s) => s.kind === 'group')
  assert.equal(frames.length, 2)
  assert.ok(
    frames.every((f) => f.prims.every((p) => p.kind !== 'path' || !p.stroke)),
    'areas are filled without a border',
  )
  const sides = frames.flatMap(({ bounds: b }) => [b.x, b.x + b.w])
  const routes = routeEdges(doc)
  const seen: number[] = []
  for (const id of lines) {
    const points = routes.get(id)!
    const xs = points.slice(1).flatMap(([x], i) => (x === points[i]![0] && Math.abs(points[i + 1]![1] - points[i]![1]) > 150 ? [x] : []))
    for (const x of xs) {
      assert.ok(x < 0 || x > NODE_W, `${id} goes through a box`)
      for (const other of [...sides, ...seen]) assert.ok(Math.abs(x - other) >= 10, `${id}: ${x} is on ${other}`)
    }
    seen.push(...xs)
  }
  assert.equal(seen.length, lines.length)
})

test('an arrow and its label stay off the title of a group, without more bends', () => {
  const box = (id: string, x: number, y: number, group?: string): Command => ({ type: 'add_node', id, label: id, x, y, ...(group && { group }) })
  const doc = execute(
    emptyDoc({ template: 'free' }),
    [
      { type: 'add_group', id: 'menu', label: '5 dishes' },
      { type: 'add_group', id: 'riders', label: 'Riders' },
      box('guest', 608, 232),
      box('app', 880, 232),
      box('soup', 608, 360, 'menu'),
      box('salad', 880, 360, 'menu'),
      // It leaves no way straight over the guest.
      box('sign', 608, 150),
      ...[194, 306, 418].map((y, i) => box(`rider${i}`, 304, y, 'riders')),
      { type: 'connect', from: 'guest', to: 'app' },
      { type: 'connect', id: 'ask', from: 'app', to: 'riders', label: 'asks for a rider' },
    ],
    ai,
  )
  const points = routeEdges(doc).get('ask')!
  assert.equal(points.length, 6)
  const title = titleBoxes(doc).find((t) => t.x > 600 - 24)!
  const label = labelsOf(doc, routeEdges(doc), widest).get('ask')!
  assert.ok(apart(label, title))
  for (const [i, [x, y]] of points.slice(1).entries()) {
    const [px, py] = points[i]!
    assert.ok(apart({ x: Math.min(x, px), y: Math.min(y, py), w: Math.abs(x - px), h: Math.abs(y - py) }, { x: title.x, y: title.y - 3, w: title.w, h: title.h + 6 }))
  }
})

test('an arrow to a group goes over what is in its way with one bend, and no other arrow lies on it', () => {
  const box = (id: string, x: number, y: number, group?: string): Command => ({ type: 'add_node', id, label: id, x, y, ...(group && { group }) })
  const doc = execute(
    emptyDoc({ template: 'free' }),
    [
      { type: 'add_group', id: 'riders', label: 'Riders' },
      box('guest', 608, 232),
      box('app', 880, 232),
      box('cook', 1152, 232),
      ...[82, 194, 306, 418].map((y, i) => box(`rider${i}`, 304, y, 'riders')),
      { type: 'connect', id: 'order', from: 'guest', to: 'cook' },
      { type: 'connect', id: 'ask', from: 'app', to: 'riders' },
    ],
    ai,
  )
  const [ask, order] = ['ask', 'order'].map((id) => routeEdges(doc).get(id)!) as [Pt[], Pt[]]
  assert.equal(ask.length, 3)
  assert.ok(Math.abs(ask[1]![1] - order[1]![1]) >= 12)
})

test('an arrow turns once instead of twice where it can', () => {
  const doc = execute(
    emptyDoc(),
    [
      { type: 'add_node', id: 'a', label: 'a', x: 0, y: 0 },
      { type: 'add_node', id: 'b', label: 'b', x: 400, y: 200 },
      { type: 'connect', id: 'e', from: 'a', to: 'b' },
    ],
    me,
  )
  assert.equal(routeEdges(doc).get('e')!.length, 3)
})

test('three or more arrows toward one side of a shape stay together, in order and without extra bends', () => {
  const node = (id: string, x: number, y: number): Command => ({ type: 'add_node', id, label: id, x, y })
  const link = (from: string, to: string, label?: string): Command => ({ type: 'connect', id: `${from}-${to}`, from, to, ...(label && { label }) })
  const services = ['a', 'b', 'c'].map((id, i) => node(id, 360, i * 112))
  const names = ['a', 'b', 'c']
  // Out of a gateway, and into the place where the results come together
  const out = routeEdges(execute(emptyDoc(), [node('gate', 0, 60), ...services, ...names.map((id) => link('gate', id))], me))
  assert.deepEqual(new Set([...out.values()].map((p) => p[0]![0])), new Set([176]))
  const back = routeEdges(execute(emptyDoc(), [node('serve', 720, 60), ...services, ...names.map((id) => link(id, 'serve'))], me))
  assert.deepEqual(new Set([...back.values()].map((p) => p.at(-1)![0])), new Set([720]))

  // A review: what to fix, the new version, and then the approval below them
  const review = routeEdges(
    execute(
      emptyDoc(),
      [node('check', 0, 0), node('fix', 360, 0), node('print', 360, 112), link('check', 'fix', 'To fix'), link('fix', 'check', 'New version'), link('check', 'print', 'Approved')],
      me,
    ),
  )
  const [fix, again, print] = ['check-fix', 'fix-check', 'check-print'].map((id) => review.get(id)!)
  assert.deepEqual([fix!.length, again!.length, print!.length], [2, 2, 4])
  const heights = [fix![0]!, again!.at(-1)!, print![0]!]
  assert.ok(heights.every(([x, y], i) => x === 176 && (!i || y > heights[i - 1]![1])))
})

test('no arrow has the same point twice in a row, because such a corner cannot be drawn', () => {
  const table = (id: string, group?: string, label = id): Command => ({ type: 'add_node', id, label, columns: ['id bigint PK', 'name text'], ...(group && { group }) })
  const link = (from: string, to: string, label?: string): Command => ({ type: 'connect', from, to, ...(label && { label }) })
  const long = 'Kitchen with a rather long name'
  const doc = [
    [table('kitchen', undefined, long)],
    [{ type: 'add_group', id: 'tickets', label: 'Tickets' } as Command, table('book', 'tickets'), table('desk', 'tickets'), table('ticket', 'tickets'), table('shelf')].concat([
      link('book', 'desk'),
      link('ticket', 'book'),
      link('shelf', 'ticket', 'Shelf'),
      link('shelf', 'tickets'),
    ]),
    [{ type: 'add_group', id: 'inner', label: 'Desk', parent: 'tickets' } as Command, table('a', 'inner'), table('b', 'inner', long), table('d', 'inner'), table('e')].concat([
      link('b', 'a'),
      link('e', 'kitchen', 'Order'),
      link('e', 'inner'),
    ]),
  ].reduce((d, batch) => execute(d, batch, ai), emptyDoc({ template: 'erd' }))
  for (const [id, points] of routeEdges(doc)) for (const [i, p] of points.slice(1).entries()) assert.notDeepEqual(p, points[i], id)
})

test('an arrow between shapes that lie on each other still has two ends', () => {
  const box = (id: string, y: number, w: number, h: number): Command => ({ type: 'add_node', id, label: id, x: 556, y, w, h })
  const doc = execute(emptyDoc({ template: 'free' }), [box('a', 83, 84, 259), box('b', 195, 176, 72), { type: 'connect', from: 'a', to: 'b' }], me)
  for (const points of routeEdges(doc).values()) assert.ok(points.length > 1)
  buildScene(doc)
})

test('a long arrow stays clear of the shapes it passes, without more bends', () => {
  const box = (id: string, x: number, y: number): Command => ({ type: 'add_node', id, label: id, x, y, w: 176, h: 72 })
  const doc = execute(
    emptyDoc({ template: 'free' }),
    [box('loans', 0, 0), box('shelf', 96, 148), box('desk', 94, 296), box('copy', 98, 444), { type: 'connect', id: 'copies', from: 'loans', to: 'copy' }],
    me,
  )
  const points = routeEdges(doc).get('copies')!
  assert.equal(points.length, 3)
  for (const [x] of points.slice(0, 2)) assert.ok(94 - x >= 12, `${x} is too close`)
})

test('an arrow that has to pass a title turns before it enters the group', () => {
  const box = (id: string, x: number, y: number, group?: string): Command => ({ type: 'add_node', id, label: id, x, y, ...(group && { group }) })
  const doc = execute(
    emptyDoc({ template: 'free' }),
    [{ type: 'add_group', id: 'south', label: 'South branch', note: 'Open day and night' }, box('gate', 0, 0), box('door', 68, 176, 'south'), { type: 'connect', id: 'in', from: 'gate', to: 'door' }],
    ai,
  )
  const points = routeEdges(doc).get('in')!
  assert.equal(points.length, 4)
  assert.ok(points[1]![1] < groupBoxes(doc).get('south')!.y)
})
