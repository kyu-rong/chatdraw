import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Grid, NODE_H, NODE_W, Session, boxOf, buildScene, emptyDoc, execute, routeEdges, titleBoxes, type Command, type Pt } from '../src/index.ts'
import { search } from '../src/routing/search.ts'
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

const area = (id: string, label: string): Command => ({ type: 'add_group', id, label })
const box = (id: string, x: number, y: number, group?: string): Command => ({ type: 'add_node', id, label: id, x, y, ...(group && { group }) })
const link = (from: string, to: string): Command => ({ type: 'connect', id: 'e', from, to })
const parts = (commands: Command[]) => {
  const doc = execute(emptyDoc({ template: 'cloud' }), commands, me)
  const points = routeEdges(doc).get('e')!
  const over = (b: { x: number; y: number; w: number; h: number }) =>
    points.slice(1).some(([x, y], i) => {
      const [px, py] = points[i]!
      return Math.min(x, px) < b.x + b.w && Math.max(x, px) > b.x && Math.min(y, py) < b.y + b.h && Math.max(y, py) > b.y
    })
  return { doc, points, over }
}

test('an arrow goes around the title of a group', () => {
  const { doc, over } = parts([area('zone', 'Availability zone'), box('top', 0, 0), box('in', 60, 300, 'zone'), box('low', 60, 400, 'zone'), link('top', 'in')])
  const [title] = [...titleBoxes(doc).values()]
  assert.ok(title && !over(title))
})

test('an arrow passes right beside what is in its way, not around the whole drawing', () => {
  const { doc, points, over } = parts([box('a', 0, 0), box('mid', 300, 0), box('b', 600, 0), box('above', 300, -700), box('below', 300, 700), link('a', 'b')])
  assert.ok(!over(boxOf(doc.nodes['mid']!)))
  for (const [, y] of points) assert.ok(Math.abs(y) < 200, `goes out to ${y}`)
})

test('a searched path does not go back over the part that leaves its shape', () => {
  const start = { port: [0, 0] as Pt, out: [24, 0] as Pt, key: 'r', cost: 24 }
  const end = { port: [0, 300] as Pt, out: [0, 276] as Pt, key: 't', cost: 24 }
  // Going straight down from where it leaves is expensive, so turning back to 12 would be the cheapest.
  const weigh = ([x, y]: Pt, [x1, y1]: Pt) => x1 - x + y1 - y + (x === 24 && x1 === 24 ? 1000 : 0)
  const { points } = search([start], [end], [12, 60], [150], weigh, 40, 5000)!
  assert.deepEqual(points.slice(0, 3), [
    [0, 0],
    [24, 0],
    [60, 0],
  ])
})
