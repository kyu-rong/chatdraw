import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Session, buildScene, emptyDoc, docSchema, execute, groupBoxes, insideNode, titleOf, boxOf, areaOf, type Command, type Doc } from '../src/index.ts'
import { ai, me } from './helpers.ts'

test('an item in a Venn diagram goes only where the circles it belongs to overlap', () => {
  const inPlace = (doc: Doc) => {
    const circles = Object.values(doc.nodes).filter((n) => n.set)
    const items = Object.values(doc.nodes).filter((n) => n.in)
    for (const n of items) {
      const { x, y, w, h } = boxOf(n)
      for (const c of circles)
        for (const p of [
          [x, y],
          [x + w, y],
          [x, y + h],
          [x + w, y + h],
        ] as [number, number][])
          assert.equal(insideNode(c, p), n.in!.includes(c.id), `${n.id} / ${c.id}`)
      for (const o of [...items.filter((o) => o.id < n.id).map(boxOf), ...circles.map(titleOf)]) assert.ok(x >= o.x + o.w || o.x >= x + w || y >= o.y + o.h || o.y >= y + h, n.id)
    }
  }
  const every = [['a'], ['b'], ['c'], ['a', 'b'], ['a', 'c'], ['b', 'c'], ['a', 'b', 'c']]
  const s = new Session(emptyDoc({ template: 'venn' }))
  s.submit(ai, [
    ...['a', 'b', 'c'].map((id): Command => ({ type: 'add_set', id, label: 'What customers want' })),
    ...every.flatMap((sets) =>
      [0, 1, 2].map((i): Command => ({ type: 'add_node', id: `${sets.join('')}${i}`, label: i ? 'User interviews' : 'Quarterly goals set together by departments', in: sets })),
    ),
  ])
  inPlace(s.doc)
  docSchema.parse(s.doc)
  // Changing the circles an item belongs to changes its position.
  s.submit(ai, [{ type: 'update_node', id: 'a1', in: ['b', 'c'] }])
  inPlace(s.doc)

  // A circle moved by a person stays, and only the new item is placed.
  const { x, y } = s.doc.nodes['a']!
  s.submit(me, [{ type: 'update_node', id: 'a', x: x - 10, y }])
  const before = s.doc.nodes
  s.submit(ai, [
    { type: 'remove', id: 'a2' },
    { type: 'add_node', id: 'new', label: 'New item', in: ['a'] },
  ])
  inPlace({ ...s.doc, nodes: { a: s.doc.nodes['a']!, b: s.doc.nodes['b']!, c: s.doc.nodes['c']!, new: s.doc.nodes['new']! } })
  for (const n of Object.values(before)) if (n.id !== 'a2') assert.equal(s.doc.nodes[n.id], n)

  // Removing a circle keeps the items and clears only their membership.
  s.submit(me, [{ type: 'remove', id: 'a' }])
  assert.deepEqual(s.doc.nodes['ab1']!.in, ['b'])
  assert.throws(() => s.submit(ai, [{ type: 'add_node', id: 'z', label: 'Z' }]), /Circles: b, c/)
  assert.throws(
    () =>
      execute(
        emptyDoc({ template: 'venn' }),
        ['a', 'b', 'c', 'd'].map((id): Command => ({ type: 'add_set', id, label: id })),
        ai,
      ),
    /at most 3/,
  )
})

test('draws several Venn diagrams side by side and shades only the emphasized parts', () => {
  const joins: Record<string, string[][]> = { INNER: [['c', 'o']], LEFT: [['c'], ['c', 'o']], RIGHT: [['o'], ['c', 'o']], FULL: [['c'], ['o'], ['c', 'o']] }
  const figure = (name: string): Command[] => [
    { type: 'add_group', id: name, label: `${name} JOIN`, note: 'Shows only rows with a match' },
    ...['c', 'o'].map((id): Command => ({ type: 'add_set', id: name + id, label: id, group: name })),
    ...[['c'], ['o'], ['c', 'o']].map((sets): Command => ({
      type: 'add_node',
      id: `${name}-${sets.join('')}`,
      label: 'Customers who ordered',
      in: sets.map((v) => name + v),
      emphasis: joins[name]!.some((a) => a.join() === sets.join()),
    })),
  ]
  const apart = (doc: Doc) => {
    const boxes = [...groupBoxes(doc).values()]
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h)))
    return boxes.length
  }
  const s = new Session(emptyDoc({ template: 'venn' }))
  s.submit(ai, ['INNER', 'LEFT', 'RIGHT'].flatMap(figure))
  assert.equal(apart(s.doc), 3)
  docSchema.parse(s.doc)
  for (const n of Object.values(s.doc.nodes)) assert.ok(n.group && n.id.startsWith(n.group))
  const areas = buildScene(s.doc)
    .shapes.filter((x) => x.kind === 'area')
    .map((x) => x.id)
  assert.deepEqual(areas.sort(), ['area:INNERc,INNERo', 'area:LEFTc', 'area:LEFTc,LEFTo', 'area:RIGHTc,RIGHTo', 'area:RIGHTo'])

  // The shaded areas add up to the area of the two circles combined.
  const size = (loops: [number, number][][]) =>
    Math.abs(
      loops.flat(0).reduce(
        (sum, loop) =>
          sum +
          loop.reduce((a, p, i) => {
            const q = loop[(i + 1) % loop.length]!
            return a + (p[0] * q[1] - q[0] * p[1]) / 2
          }, 0),
        0,
      ),
    )
  const pair = ['LEFTc', 'LEFTo'].map((id) => s.doc.nodes[id]!)
  const [only, both] = [size(areaOf(pair, ['LEFTc'])), size(areaOf(pair, ['LEFTc', 'LEFTo']))]
  assert.ok(Math.abs(only + both - Math.PI * (pair[0]!.w! / 2) ** 2) < 200, `${only} ${both}`)

  // Even after a person moves something, a new figure goes in whole, where it overlaps nothing.
  s.submit(me, [{ type: 'update_node', id: 'INNERc', x: s.doc.nodes['INNERc']!.x - 5, y: s.doc.nodes['INNERc']!.y }])
  const before = s.doc.nodes
  s.submit(ai, figure('FULL'))
  assert.equal(apart(s.doc), 4)
  for (const n of Object.values(before)) assert.equal(s.doc.nodes[n.id], n)

  s.submit(ai, [{ type: 'remove', id: 'LEFT' }])
  assert.ok(!Object.keys(s.doc.nodes).some((id) => id.startsWith('LEFT')))
  s.submit(me, [{ type: 'remove', id: 'RIGHT', contents: 'keep' }])
  assert.ok(s.doc.nodes['RIGHTc']!.pinned && !s.doc.nodes['RIGHTc']!.group)
})

test('tidying keeps a Venn diagram in one piece when its canvas has another template', () => {
  const s = new Session(emptyDoc({ template: 'venn' }))
  s.submit(ai, [
    ...['tea', 'coffee'].map((id): Command => ({ type: 'add_set', id, label: id })),
    ...[['tea'], ['coffee'], ['tea', 'coffee']].map((sets): Command => ({ type: 'add_node', id: `only-${sets.join('-')}`, label: sets.join(' and '), in: sets })),
  ])
  const free: Doc = { ...s.doc, meta: { ...s.doc.meta, template: 'free' } }
  const mixed = execute(free, [{ type: 'add_node', id: 'shop', label: 'Shop' }], ai)
  const { nodes } = execute(mixed, [{ type: 'tidy' }], me)
  const circles = ['tea', 'coffee'].map((id) => nodes[id]!)
  for (const n of Object.values(nodes).filter((n) => n.in)) {
    const { x, y, w, h } = boxOf(n)
    for (const c of circles) assert.equal(insideNode(c, [x + w / 2, y + h / 2]), n.in!.includes(c.id), `${n.id} / ${c.id}`)
  }
  for (const c of circles) assert.ok(boxOf(nodes['shop']!).y + boxOf(nodes['shop']!).h <= c.y)
})
