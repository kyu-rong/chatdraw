import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boxOf, buildScene, commandSchema, docSchema, emptyDoc, execute, insideNode, portOf, revert, stacked, toSvg, zoneBoxes, type Command, type Doc, type Node } from '../src/index.ts'

const me = { kind: 'human', id: 'u', name: '' } as const
const run = (doc: Doc, ...commands: Command[]) => execute(doc, commands, me)
const shape = (id: string, x: number, more = {}): Command => ({ type: 'add_node', id, label: '', x, y: 0, w: 100, h: 60, ...more })
const order = (doc: Doc) =>
  stacked(doc)
    .map((n) => n.id)
    .join('')

test('a rotated shape takes a rectangle that covers its corners', () => {
  const doc = run(emptyDoc(), shape('a', 0, { angle: 90 }))
  const box = boxOf(doc.nodes['a']!)
  assert.deepEqual([box.x, box.y, box.w, box.h].map(Math.round), [20, -20, 60, 100])
  assert.ok(insideNode(doc.nodes['a']!, [50, -15]))
  assert.ok(!insideNode(doc.nodes['a']!, [5, 30]))
})

test('connection points lie on the actual border for any shape and angle', () => {
  for (const kind of ['rect', 'ellipse', 'diamond'] as const) {
    for (const angle of [0, 30, 90, 200]) {
      const node = { id: 'n', label: '', x: 0, y: 0, w: 200, h: 120, shape: kind, angle, corners: 'sharp' } as Node
      for (const side of ['l', 'r', 't', 'b'] as const) {
        const p = portOf(node, side, 9)
        assert.ok(insideNode(node, p, 0.5) && !insideNode(node, p, -0.5), `${kind} ${angle} ${side}`)
      }
    }
  }
})

test('moving one step in the order jumps over the next shape that really overlaps', () => {
  let doc = run(emptyDoc(), shape('a', 0), shape('b', 900), shape('c', 50))
  doc = run(doc, { type: 'reorder', ids: ['a'], to: 'up' })
  assert.equal(order(doc), 'bca')
  assert.equal(run(doc, { type: 'reorder', ids: ['a'], to: 'up' }), doc)
  assert.equal(order(run(doc, { type: 'reorder', ids: ['a'], to: 'back' })), 'abc')
  assert.equal(order(run(doc, shape('d', 0))), 'bcad')
})

test('styling stores only what was set, and null returns to the theme', () => {
  let doc = run(emptyDoc(), shape('a', 0, { fill: 'none' }), shape('b', 300), { type: 'connect', id: 'e', from: 'a', to: 'b' })
  doc = run(doc, { type: 'update_node', id: 'a', fill: 'blue', opacity: 40 }, { type: 'update_edge', id: 'e', stroke: '#ff0000', line: 'dotted' })
  const svg = toSvg(buildScene(doc), () => undefined)
  for (const part of ['opacity="0.4"', '#ff0000']) assert.ok(svg.includes(part), part)
  doc = run(doc, { type: 'update_node', id: 'a', fill: null, opacity: null }, { type: 'update_edge', id: 'e', stroke: null, line: null })
  assert.ok(!('fill' in doc.nodes['a']!) && !('opacity' in doc.nodes['a']!) && !('stroke' in doc.edges['e']!))
})

test('rejects dangerous links and invalid colors', () => {
  for (const bad of [{ link: 'javascript:alert(1)' }, { fill: 'url(#x)' }, { stroke: '"><script>' }, { opacity: 200 }]) {
    assert.ok(!commandSchema.safeParse({ type: 'update_node', id: 'a', ...bad }).success, JSON.stringify(bad))
  }
  assert.ok(commandSchema.safeParse({ type: 'update_node', id: 'a', link: 'https://example.com' }).success)
})

test('borderless text takes the size of its content, and dragging scales it or rewraps its lines', () => {
  let doc = run(emptyDoc(), { type: 'add_node', id: 't', label: 'hello wide world\nsecond', shape: 'text', x: 0, y: 0, h: 500, fill: 'none' })
  const at = () => boxOf(doc.nodes['t']!)
  const { w, h } = at()
  assert.ok(!('h' in doc.nodes['t']!) && !('fill' in doc.nodes['t']!) && h < 80)
  // Rotating alone does not change the size.
  assert.equal(run(doc, { type: 'update_node', id: 't', x: 0, y: 0, w, h, angle: 30 }).nodes['t']!.w, undefined)
  const big = run(doc, { type: 'update_node', id: 't', x: 0, y: 0, w: w * 2, h: h * 2 })
  assert.equal(big.nodes['t']!.size, 40)
  doc = run(doc, { type: 'update_node', id: 't', x: 0, y: 0, w: 90, h })
  assert.ok(at().w === 90 && at().h > h)
  assert.throws(() => run(doc, shape('b', 0, { label: 'x'.repeat(81) })), /80/)
})

test('an arrow can be reconnected to another shape, but not to itself', () => {
  let doc = run(emptyDoc(), shape('a', 0), shape('b', 300), shape('c', 600), { type: 'connect', id: 'e', from: 'a', to: 'b', label: 'x' })
  doc = run(doc, { type: 'update_edge', id: 'e', to: 'c' }, { type: 'update_edge', id: 'e', heads: 'none', ...{ size: 30, fill: 'red' } })
  assert.deepEqual(doc.edges['e'], { id: 'e', from: 'a', to: 'c', label: 'x', heads: 'none' })
  assert.throws(() => run(doc, { type: 'update_edge', id: 'e', to: 'a' }), /Self/)
  assert.throws(() => run(doc, { type: 'update_edge', id: 'e', to: 'zz' }), /does not exist/)
  const edge = (d: Doc) =>
    buildScene(d)
      .shapes.find((s) => s.kind === 'edge')!
      .prims.filter((p) => p.kind === 'path' && p.stroke).length
  assert.equal(edge(run(doc, { type: 'update_edge', id: 'e', heads: 'both' })) - edge(doc), 2)
})

test('moving or removing a zone keeps the others in place, and is undone in one step', () => {
  let doc = execute(
    emptyDoc({ template: 'workflow' }),
    [
      { type: 'add_node', id: 'a', label: 'A', zone: 'actor' },
      { type: 'add_node', id: 'b', label: 'B', zone: 'process' },
      { type: 'add_node', id: 'c', label: 'C', zone: 'output' },
      { type: 'connect', from: 'a', to: 'b' },
      { type: 'connect', from: 'b', to: 'c' },
    ],
    { kind: 'agent', id: 'x', name: '' },
  )
  const before = doc
  const was = zoneBoxes(doc)
  const box = { x: 3000, y: 900, w: 260, h: 200 }
  doc = run(doc, { type: 'set_zone', id: 'process', box }, { type: 'update_node', id: 'b', x: 3040, y: 960 }, { type: 'set_zone', id: 'process', title: 'Progress', fill: 'blue' })
  const now = zoneBoxes(doc)
  assert.deepEqual(now.get('process'), box)
  assert.deepEqual([now.get('actor'), now.get('output')], [was.get('actor'), was.get('output')])
  assert.ok(toSvg(buildScene(doc), () => undefined).includes('Progress'))
  assert.deepEqual(docSchema.parse(JSON.parse(JSON.stringify(doc))), doc)
  // Shrinking makes it smaller by exactly that much.
  assert.equal(zoneBoxes(run(doc, { type: 'set_zone', id: 'actor', box: { x: 0, y: 0, w: 50, h: 50 } })).get('actor')!.w, 50)
  const gone = run(doc, { type: 'set_zone', id: 'output', hidden: true })
  assert.ok(!zoneBoxes(gone).has('output') && gone.nodes['c'])
  assert.deepEqual(revert(gone, before, gone), before)
  const add = { type: 'add_node', id: 'd', label: 'D', zone: 'output' } as const
  assert.ok(!zoneBoxes(run(gone, add)).has('output'))
  assert.ok(zoneBoxes(run(gone, { type: 'remove', id: 'c' }, add)).has('output'))
  assert.throws(() => run(doc, { type: 'set_zone', id: 'nope', title: 'x' }), /does not exist/)
})

test('all text that a person can edit is marked', () => {
  const doc = run(
    emptyDoc({ template: 'web-service' }),
    { type: 'add_node', id: 'a', label: 'A', note: 'About', zone: 'client' },
    { type: 'add_node', id: 'b', label: 'B', zone: 'service' },
    { type: 'connect', id: 'e', from: 'a', to: 'b', label: 'Arrow' },
    { type: 'add_node', id: 't', label: 'Text', shape: 'text', x: 0, y: 900 },
  )
  const parts = (d: Doc) => new Map(buildScene(d).shapes.map((s) => [s.id, s.prims.flatMap((p) => (p.kind === 'text' ? [p.part] : []))]))
  const all = parts(doc)
  assert.deepEqual([all.get('a'), all.get('e'), all.get('t'), all.get('zone:client')], [['name', 'note'], ['name'], ['name'], ['name']])
  // The summary on a folded card is generated, so it cannot be edited.
  const card = parts(run(emptyDoc(), { type: 'add_group', id: 'g', label: 'G' }, { type: 'add_node', id: 'a', label: 'A', group: 'g' }, { type: 'update_group', id: 'g', folded: true })).get('g')!
  assert.equal(card[0], 'name')
  assert.ok(card.length > 1 && card.slice(1).every((part) => !part))
})

test('an SVG gets smaller in a narrow page and keeps its shape', () => {
  const [root] = /<svg[^>]*>/.exec(toSvg(buildScene(run(emptyDoc(), shape('a', 0))), () => undefined))!
  assert.match(root, /viewBox="[^"]+" width="\d+" height="\d+" style="max-width:100%;height:auto"/)
})

test('a box cannot have a name as its id that every object already has', () => {
  for (const id of ['constructor', 'toString', '__proto__']) assert.equal(commandSchema.safeParse({ type: 'add_node', id, label: 'Class' }).success, false)
  assert.ok(commandSchema.safeParse({ type: 'add_node', id: 'constructor-box', label: 'constructor' }).success)
})
