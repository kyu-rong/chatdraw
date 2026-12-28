import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Session, bend, boxOf, buildScene, bundled, docSchema, emptyDoc, execute, routeEdges, spotFor, visible, type Command, type Doc, type Pt } from '../src/index.ts'

import { ai, me } from './helpers.ts'

const box = (id: string, x: number, y: number): Command => ({ type: 'add_node', id, label: id, x, y })
const run = (doc: Doc, ...commands: Command[]) => execute(doc, commands, me)
const two = (x: number, y: number) => run(emptyDoc(), box('a', 0, 0), box('b', x, y), { type: 'connect', id: 'e', from: 'a', to: 'b', label: 'Name' })
const path = (doc: Doc) => routeEdges(doc).get('e')!
const moved = (doc: Doc, leg: number, at: number) => run(doc, { type: 'update_edge', id: 'e', route: bend(doc.nodes['a']!, doc.nodes['b']!, path(doc), leg, at) })
const square = (points: Pt[]) => points.slice(1).every(([x, y], i) => x === points[i]![0] || y === points[i]![1])

test('dragging the middle of an arrow bends it there, and moving both shapes together keeps its form', () => {
  const doc = moved(two(500, 200), 1, 220)
  assert.deepEqual(
    path(doc).map((p) => p[0]),
    [176, 220, 220, 500],
  )
  const both = run(doc, { type: 'update_node', id: 'a', x: 30, y: 40 }, { type: 'update_node', id: 'b', x: 530, y: 240 })
  assert.deepEqual(
    path(both),
    path(doc).map(([x, y]) => [x + 30, y + 40]),
  )
  assert.deepEqual(docSchema.parse(JSON.parse(JSON.stringify(doc))), doc)
})

test('straight arrows and the parts attached to an end can be dragged too', () => {
  const straight = two(500, 0)
  assert.equal(path(straight).length, 2)
  const up = path(moved(straight, 0, -80))
  assert.ok(square(up) && up.length === 6 && up[2]![1] === -80 && up[3]![1] === -80, JSON.stringify(up))
  assert.deepEqual(path(moved(straight, 0, 36)), path(straight), 'putting it back makes it straight again')
  const bent = two(500, 200)
  for (const leg of [0, 2]) {
    const points = path(moved(bent, leg, 130))
    assert.ok(square(points) && points.some((p, i) => p[1] === 130 && points[i + 1]?.[1] === 130), JSON.stringify(points))
    assert.deepEqual([points[0], points.at(-1)], [path(bent)[0], path(bent).at(-1)])
  }
})

test('when a moved path would cross its own shape, the engine finds a new one', () => {
  const doc = moved(two(500, 200), 1, 220)
  const far = run(doc, { type: 'update_node', id: 'b', x: -500, y: 200 })
  const { route: _route, ...edge } = far.edges['e']!
  assert.deepEqual(path(far), path({ ...far, edges: { e: edge } }))
})

test('a moved label follows its arrow, and finds a new place when the arrow connects to another shape', () => {
  const doc = two(500, 0)
  const at = (d: Doc) => {
    const p = buildScene(d)
      .shapes.find((s) => s.id === 'e')!
      .prims.find((q) => q.kind === 'text')!
    return p.kind === 'text' ? [p.x, p.y] : []
  }
  const named = run(doc, { type: 'update_edge', id: 'e', labelAt: spotFor(path(doc), [250, -20]) })
  assert.deepEqual(at(named).map(Math.round), [250, -20])
  const [x, y] = at(run(named, { type: 'update_node', id: 'a', x: 0, y: 100 }, { type: 'update_node', id: 'b', x: 500, y: 100 }))
  assert.deepEqual(
    [x, y].map((v) => Math.round(v!)),
    [250, 80],
  )
  const other = run(named, box('c', 500, 400), { type: 'update_edge', id: 'e', to: 'c' })
  assert.equal(other.edges['e']!.labelAt, undefined)
})

test('a moved arrow is undone in one step, and released when the AI moves a shape far away', () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(ai, [
    { type: 'add_node', id: 'a', label: 'A' },
    { type: 'add_node', id: 'b', label: 'B' },
    { type: 'connect', id: 'e', from: 'a', to: 'b' },
  ])
  const before = s.doc
  s.submit(me, [{ type: 'update_edge', id: 'e', route: bend(s.doc.nodes['a']!, s.doc.nodes['b']!, path(s.doc), 0, path(s.doc)[0]![1] - 70) }])
  assert.ok(s.doc.edges['e']!.route)
  s.undo(me)
  assert.deepEqual(s.doc, before)
  s.redo(me)
  s.submit(ai, [
    { type: 'add_node', id: 'c', label: 'C' },
    { type: 'connect', from: 'a', to: 'c' },
    { type: 'connect', from: 'c', to: 'b' },
  ])
  const gap = (d: Doc) =>
    Math.hypot(d.nodes['b']!.x - d.nodes['a']!.x - (before.nodes['b']!.x - before.nodes['a']!.x), d.nodes['b']!.y - d.nodes['a']!.y - (before.nodes['b']!.y - before.nodes['a']!.y))
  assert.equal(Boolean(s.doc.edges['e']!.route), gap(s.doc) <= 48)
})

test('finds the original arrows behind a line merged at a card', () => {
  const doc = run(
    emptyDoc(),
    { type: 'add_group', id: 'g', label: 'G' },
    ...['a', 'b'].map((id, i): Command => ({ type: 'add_node', id, label: id, x: 0, y: i * 200, group: 'g' })),
    box('c', 800, 0),
    { type: 'connect', id: 'ac', from: 'a', to: 'c' },
    { type: 'connect', id: 'cb', from: 'c', to: 'b' },
    { type: 'update_group', id: 'g', folded: true },
  )
  const [id] = Object.keys(visible(doc).edges)
  assert.deepEqual(
    bundled(doc, id!).map((e) => e.id),
    ['ac', 'cb'],
  )
  assert.deepEqual(bundled(doc, 'ac'), [])
})

test('an arrow turned around keeps its form and its label, and no box moves', () => {
  const bent = run(moved(two(500, 200), 1, 220), { type: 'update_edge', id: 'e', labelAt: { t: 0.25, dx: 10, dy: -20 } })
  const turned = run(bent, { type: 'update_edge', id: 'e', from: 'b', to: 'a' })
  assert.deepEqual(path(turned), path(bent).toReversed())
  assert.deepEqual(turned.edges['e']!.labelAt, { t: 0.75, dx: 10, dy: -20 })
  assert.deepEqual(turned.nodes, bent.nodes)
  assert.deepEqual(run(turned, { type: 'update_edge', id: 'e', from: 'a', to: 'b' }), bent)
})

const all = ['l', 'r', 't', 'b'] as const
test('an arrow attaches to any side of both shapes, wherever they are, without crossing them', () => {
  for (const [x, y] of [
    [500, 0],
    [-500, 0],
    [0, 300],
    [0, -300],
    [400, 260],
    [-400, -260],
    [230, 40],
  ] as const) {
    const doc = two(x, y)
    const [a, b] = [boxOf(doc.nodes['a']!), boxOf(doc.nodes['b']!)]
    const sideOf = ([px, py]: Pt, n: typeof a) => (px === n.x ? 'l' : px === n.x + n.w ? 'r' : py === n.y ? 't' : py === n.y + n.h ? 'b' : undefined)
    for (const from of all)
      for (const to of all) {
        const points = path(run(doc, { type: 'update_edge', id: 'e', sides: { from, to } }))
        const where = `${from} to ${to} at ${x},${y}: ${JSON.stringify(points)}`
        assert.deepEqual([sideOf(points[0]!, a), sideOf(points.at(-1)!, b)], [from, to], where)
        assert.ok(square(points), where)
        for (const n of [a, b])
          for (const [i, [px, py]] of points.slice(1).entries()) {
            const [qx, qy] = points[i]!
            assert.ok(!(Math.min(px, qx) < n.x + n.w - 1 && Math.max(px, qx) > n.x + 1 && Math.min(py, qy) < n.y + n.h - 1 && Math.max(py, qy) > n.y + 1), `crosses: ${where}`)
          }
      }
  }
})

test('only the end that a person attached stays on its side', () => {
  const doc = run(two(500, 0), box('c', 0, 400), { type: 'update_edge', id: 'e', sides: { from: 't' } })
  assert.equal(path(doc)[0]![1], 0)
  // The other end moves to another shape, and the side stays. When this end itself moves, the side no longer means anything.
  assert.deepEqual(run(doc, { type: 'update_edge', id: 'e', to: 'c' }).edges['e']!.sides, { from: 't' })
  assert.equal(run(doc, { type: 'update_edge', id: 'e', from: 'c' }).edges['e']!.sides, undefined)
  assert.deepEqual(run(doc, { type: 'update_edge', id: 'e', from: 'b', to: 'a' }).edges['e']!.sides, { to: 't' })
  assert.equal(run(doc, { type: 'update_edge', id: 'e', sides: null }).edges['e']!.sides, undefined)
  assert.deepEqual(docSchema.parse(JSON.parse(JSON.stringify(doc))), doc)
})
