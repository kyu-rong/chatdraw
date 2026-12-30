import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildScene, docSchema, emptyDoc, execute, formatOf, groupBoxes, outlineBoxes, Session, visible, type Command, type Doc } from '../src/index.ts'
import { ai, me } from './helpers.ts'

const group = (id: string, more: object = {}): Command => ({ type: 'add_group', id, label: id, ...more })
const node = (id: string, at?: string): Command => ({ type: 'add_node', id, label: id, ...(at && { group: at }) })
const link = (from: string, to: string): Command => ({ type: 'connect', from, to })
const zones: Command[] = [
  group('vpc'),
  ...['a', 'b'].flatMap((z) => [group(`zone-${z}`, { parent: 'vpc', line: 'dashed' }), node(`app-${z}`, `zone-${z}`), node(`db-${z}`, `zone-${z}`), link(`app-${z}`, `db-${z}`)]),
  node('lb', 'vpc'),
]
const apps = group('scaling', { around: ['app-a', 'app-b'] })
const draw = (...more: Command[]) => execute(emptyDoc({ template: 'cloud' }), [...zones, ...more], ai)
const places = (doc: Doc) => Object.values(doc.nodes).map(({ id, x, y }) => [id, x, y])

test('an outline goes around boxes of different groups, which stay where they are and in their groups', () => {
  const doc = draw(apps)
  assert.equal(doc.nodes['app-a']!.group, 'zone-a')
  assert.deepEqual(places(doc), places(draw()))
  assert.deepEqual([...groupBoxes(doc)], [...groupBoxes(draw())])
  const [box, more] = outlineBoxes(doc).get('scaling')!
  assert.equal(more, undefined)
  for (const id of ['app-a', 'app-b']) {
    const { x, y } = doc.nodes[id]!
    assert.ok(x > box!.x && y > box!.y && x < box!.x + box!.w && y < box!.y + box!.h)
  }
})

test('an outline never claims a box that does not belong to it', () => {
  assert.equal(outlineBoxes(draw(group('odd', { around: ['app-a', 'db-b'] }))).get('odd')!.length, 2)
})

test('an outline does not cross a group that none of its boxes is in', () => {
  const at = (id: string, group: string, x: number, y: number): Command => ({ type: 'add_node', id, label: id, group, x, y })
  const doc = execute(
    emptyDoc({ template: 'cloud' }),
    [group('left'), group('middle'), group('right'), at('a', 'left', 0, 0), at('b', 'middle', 300, 60), at('c', 'right', 600, 0), group('odd', { around: ['a', 'c'] })],
    me,
  )
  assert.equal(outlineBoxes(doc).get('odd')!.length, 2)
})

test('an arrow can end at an outline, but not one from inside it', () => {
  const doc = draw(link('lb', 'app-a'), link('lb', 'app-b'), apps)
  const whole = draw(apps, link('lb', 'scaling'))
  assert.deepEqual(places(whole), places(doc))
  assert.ok(buildScene(whole).shapes.some((s) => s.kind === 'edge' && s.id === 'lb-scaling'))
  assert.throws(() => draw(apps, link('app-a', 'scaling')), /goes around/)
})

test('nothing can go into an outline, and boxes of one place get a normal group instead', () => {
  assert.throws(() => draw(apps, node('x', 'scaling')), /only an outline/)
  assert.throws(() => draw(apps, group('x', { parent: 'scaling' })), /only an outline/)
  assert.throws(() => draw(apps, { type: 'update_group', id: 'scaling', folded: true }), /only an outline/)
  assert.throws(() => draw(group('x', { around: ['app-a', 'db-a'] })), /same place/)
  assert.throws(() => draw(group('x', { around: ['app-a', 'app-b'], parent: 'vpc' })), /Leave out/)
})

test('an outline lets go of boxes that are removed, comes back with undo, and goes when none are left', () => {
  const session = new Session(draw(apps, link('lb', 'scaling')))
  session.submit(me, [{ type: 'remove', id: 'app-a' }])
  assert.deepEqual(session.doc.groups['scaling']!.around, ['app-b'])
  session.undo(me)
  assert.deepEqual(session.doc.groups['scaling']!.around, ['app-a', 'app-b'])
  session.submit(me, [
    { type: 'remove', id: 'app-a' },
    { type: 'remove', id: 'app-b' },
  ])
  assert.equal(session.doc.groups['scaling'], undefined)
  assert.equal(session.doc.edges['lb-scaling'], undefined)
  docSchema.parse(session.doc)
})

test('removing an outline leaves its boxes', () => {
  for (const contents of ['keep', 'remove', undefined] as const) {
    const doc = draw(apps, { type: 'remove', id: 'scaling', ...(contents && { contents }) })
    assert.deepEqual([doc.groups['scaling'], Object.keys(doc.nodes).length], [undefined, 5])
  }
})

test('an outline goes around the card of a folded zone, and hides when one card holds all of it', () => {
  const fold = (id: string): Command => ({ type: 'update_group', id, folded: true })
  assert.deepEqual(visible(draw(apps, fold('zone-a'))).groups['scaling']!.around, ['zone-a', 'app-b'])
  assert.equal(visible(draw(apps, fold('vpc'))).groups['scaling'], undefined)
  buildScene(draw(apps, link('lb', 'scaling'), fold('zone-a')))
  buildScene(draw(apps, node('user'), link('user', 'scaling'), fold('vpc')))
})

test('the border of a group and of an outline takes a color, and an outline has no background', () => {
  const strokes = (doc: Doc, id: string) =>
    buildScene(doc)
      .shapes.find((s) => s.id === id)!
      .prims.flatMap((p) => (p.kind === 'path' && p.stroke ? [p.stroke] : []))
  const color = '#aa3300'
  assert.equal(strokes(draw(), 'vpc').length, 0)
  assert.ok(strokes(draw({ type: 'update_group', id: 'vpc', stroke: color }), 'vpc').includes(color))
  const doc = draw(apps, { type: 'update_group', id: 'scaling', stroke: color, fill: 'blue' })
  assert.ok(strokes(doc, 'scaling').includes(color))
  assert.equal(doc.groups['scaling']!.fill, undefined)
})

test('only a diagram with something new needs the newer format', () => {
  assert.deepEqual([formatOf(draw()), formatOf(draw(apps)), formatOf(draw({ type: 'update_group', id: 'vpc', stroke: 'red' }))], ['1.0.0', '1.1.0', '1.1.0'])
  assert.deepEqual(docSchema.parse(JSON.parse(JSON.stringify(draw(apps)))), draw(apps))
})
