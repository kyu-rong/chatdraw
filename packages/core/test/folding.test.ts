import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Session, buildScene, emptyDoc, docSchema, foldingOf, groupBoxes, standIn, unfoldedMoves, visible, boxOf, type Command, type Doc } from '../src/index.ts'
import { ai, me } from './helpers.ts'

test('a folded group keeps the order as a small card, and unfolding restores everything exactly', () => {
  const s = new Session(emptyDoc({ template: 'free' }))
  s.submit(ai, [
    ...['front', 'back'].flatMap((g): Command[] => [
      { type: 'add_group', id: g, label: g },
      { type: 'add_group', id: `${g}in`, label: `${g}in`, parent: g },
      ...[1, 2, 3].map((i): Command => ({ type: 'add_node', id: `${g}${i}`, label: `${g}${i}`, group: i === 3 ? `${g}in` : g })),
    ]),
    { type: 'add_node', id: 'user', label: 'User' },
    { type: 'connect', id: 'e0', from: 'user', to: 'front1', label: 'open' },
    { type: 'connect', id: 'e1', from: 'front1', to: 'back1' },
    { type: 'connect', id: 'e2', from: 'front3', to: 'back3' },
    { type: 'connect', id: 'e3', from: 'back2', to: 'front2' },
    { type: 'connect', id: 'e4', from: 'front1', to: 'front3' },
  ])
  const open = s.doc
  const scene = JSON.stringify(buildScene(open))
  const fold = (id: string, folded: boolean) => s.submit(me, [{ type: 'update_group', id, folded }])
  fold('back', true)
  assert.deepEqual(s.doc.nodes, open.nodes)
  let view = visible(s.doc)
  const was = groupBoxes(open)
  assert.ok(view.nodes['back']!.w! < was.get('back')!.w)
  // The card does not grow to fill the space even with something unfolded beside it.
  assert.ok(view.nodes['back']!.w! <= 260 && view.nodes['back']!.h! <= 120)
  const [ids, at] = [['user', 'front', 'back'], (doc: Doc, id: string) => groupBoxes(doc).get(id) ?? boxOf(doc.nodes[id]!)]
  const order = (doc: Doc, axis: 'x' | 'y') => ids.flatMap((a) => ids.map((b) => Math.sign(at(doc, a)[axis] - at(doc, b)[axis]))).join()
  for (const axis of ['x', 'y'] as const) assert.equal(order(view, axis), order(open, axis))
  assert.equal(standIn(s.doc, 'back3'), 'back')
  assert.equal(standIn(s.doc, 'front3'), 'front3')
  fold('front', true)
  view = visible(s.doc)
  assert.deepEqual(Object.keys(view.nodes).sort(), ['back', 'front', 'user'])
  // A single arrow keeps its label and id, and several become one thick arrow with heads at both ends.
  assert.equal(view.edges['e0']!.label, 'open')
  const bundle = Object.values(view.edges).filter((e) => e.id !== 'e0')
  assert.equal(bundle.length, 1)
  assert.ok(bundle[0]!.weight === 2 && bundle[0]!.heads === 'both')
  assert.deepEqual(docSchema.parse(s.doc), s.doc)
  // In the shrunken view a move shows by exactly that much, and the arrangement inside the card stays the same.
  const card = view.nodes['back']!
  const moves = Object.values(foldingOf(s.doc).nodes).flatMap((n): Command[] => (n.group?.startsWith('back') ? [{ type: 'update_node', id: n.id, x: n.x - 400, y: n.y }] : []))
  s.submit(me, unfoldedMoves(s.doc, moves))
  const moved = visible(s.doc).nodes['back']!
  assert.deepEqual([moved.x, moved.y], [card.x - 400, card.y])
  assert.equal(s.doc.nodes['back1']!.y - s.doc.nodes['back2']!.y, open.nodes['back1']!.y - open.nodes['back2']!.y)
  s.undo(me)
  // If nothing was moved, the coordinates do not change at all.
  const still = Object.values(foldingOf(s.doc).nodes).map((n): Command => ({ type: 'update_node', id: n.id, x: n.x, y: n.y }))
  for (const c of unfoldedMoves(s.doc, still)) if (c.type === 'update_node') assert.deepEqual([c.x, c.y], [open.nodes[c.id]!.x, open.nodes[c.id]!.y])
  fold('back', false)
  fold('front', false)
  assert.deepEqual(s.doc, open)
  assert.equal(JSON.stringify(buildScene(s.doc)), scene)
})

test('sections fold too, and a folded sequence leaves no messages or lifelines behind', () => {
  const s = new Session(emptyDoc({ template: 'sequence' }))
  s.submit(ai, [
    { type: 'add_node', id: 'x', label: 'X' },
    { type: 'add_node', id: 'y', label: 'Y' },
    { type: 'connect', id: 'm', from: 'x', to: 'y', label: 'hi' },
    { type: 'add_section', id: 'web', label: 'Web', template: 'web-service' },
    { type: 'add_node', id: 'api', label: 'API', zone: 'service', group: 'web' },
    { type: 'add_section', id: 'seq', label: 'Login', template: 'sequence' },
    { type: 'add_node', id: 'a', label: 'A', group: 'seq' },
    { type: 'add_node', id: 'b', label: 'B', group: 'seq' },
    { type: 'connect', id: 'n', from: 'a', to: 'b', label: 'go' },
  ])
  s.submit(me, [
    { type: 'update_group', id: 'web', folded: true },
    { type: 'update_group', id: 'seq', folded: true },
  ])
  const ids = buildScene(s.doc).shapes.map((q) => q.id)
  assert.deepEqual(ids.sort(), ['life:x', 'life:y', 'm', 'seq', 'web', 'x', 'y'])
})
