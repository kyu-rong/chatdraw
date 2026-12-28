import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Session, buildScene, docSchema, emptyDoc, type Command } from '../src/index.ts'
import { ai, me } from './helpers.ts'

const picture = (id: string, icon: string, people?: string[]): Command => ({ type: 'add_node', id, label: id, icon, ...(people && { people }) })
const start = (...changes: Command[]) => {
  const s = new Session(emptyDoc({ template: 'free' }))
  s.submit(ai, changes)
  return s
}
const icons = (s: Session) => Object.values(s.doc.nodes).map((n) => n.icon)

test('a name has the same look in every picture, whatever the order', () => {
  const s = start(picture('a', 'people:angry-0', ['Mina']), picture('b', 'people:teach-0-0', ['Joon', ' mina']), picture('c', 'people:walk-0', ['JOON']))
  assert.deepEqual(icons(s), ['people:angry-1', 'people:teach-2-1', 'people:walk-2'])
  // A later request, with numbers that someone made up
  s.submit(ai, [picture('d', 'people:meet-7-7-7', ['Sua', 'Joon', 'Mina'])])
  assert.equal(s.doc.nodes['d']!.icon, 'people:meet-3-2-1')
})

test('a person keeps the look after everything is deleted and drawn again in another order', () => {
  const s = start(picture('a', 'people:walk-0', ['Mina']), picture('b', 'people:walk-0', ['Joon']))
  s.submit(ai, [
    { type: 'remove', id: 'a' },
    { type: 'remove', id: 'b' },
  ])
  s.submit(ai, [picture('c', 'people:run-0', ['Joon']), picture('d', 'people:run-0', ['Mina'])])
  assert.deepEqual(icons(s), ['people:run-2', 'people:run-1'])
  s.undo(me)
  assert.ok(docSchema.parse(JSON.parse(JSON.stringify(s.doc))).meta.cast)
})

test('the AI has to name everyone in a picture', () => {
  assert.throws(() => start(picture('a', 'people:walk-0')), /shows one person/)
  assert.throws(() => start(picture('a', 'people:teach-0-0', ['Mina'])), /shows 2 people/)
})

test('without names, the main person is still the same in every picture', () => {
  const s = new Session(emptyDoc({ template: 'free' }))
  s.submit(
    me,
    ['people:walk-0', 'people:talk-0-0', 'people:work-0'].map((icon, i) => ({ type: 'draw_node', id: `n${i}`, label: '', icon, x: i * 300, y: 0 })),
  )
  assert.deepEqual(icons(s), ['people:walk-1', 'people:talk-1-2', 'people:work-1'])
})

test('a person keeps the look when the action changes or the box is renamed', () => {
  const s = start(picture('a', 'people:walk-0', ['Mina']), picture('b', 'people:walk-0', ['Joon']))
  s.submit(ai, [{ type: 'update_node', id: 'b', icon: 'people:run-0' }])
  s.submit(me, [{ type: 'update_node', id: 'b', label: 'Runs home' }])
  assert.equal(s.doc.nodes['b']!.icon, 'people:run-2')
  s.submit(me, [{ type: 'update_node', id: 'b', icon: 'logos:redis' }])
  assert.equal(s.doc.nodes['b']!.people, undefined)
})

test('up to nine people look different, and a look is free again when its person is gone', () => {
  const names = [...'abcdefghi']
  const s = start(...names.map((name) => picture(name, 'people:walk-0', [name])))
  assert.equal(new Set(icons(s)).size, 9)
  s.submit(ai, [{ type: 'remove', id: 'd' }])
  s.submit(ai, [picture('j', 'people:walk-0', ['j'])])
  assert.equal(s.doc.nodes['j']!.icon, 'people:walk-4')
  // The tenth at the same time has to share
  s.submit(ai, [picture('k', 'people:walk-0', ['k'])])
  assert.match(s.doc.nodes['k']!.icon!, /^people:walk-[1-9]$/)
})

test('a box too small for the picture shows a small icon next to the name, not a dot', () => {
  const s = start(picture('a', 'people:walk-0', ['Mina']))
  const side = () =>
    buildScene(s.doc)
      .shapes.flatMap((shape) => shape.prims)
      .flatMap((p) => (p.kind === 'icon' ? p.size : []))[0]!
  assert.ok(side() > 100)
  for (const [w, h] of [
    [90, 70],
    [160, 108],
    [56, 200],
  ] as const) {
    s.submit(me, [{ type: 'resize_node', id: 'a', x: 0, y: 0, w, h }])
    assert.ok(side() >= 28, `${w}x${h}: ${side()}`)
  }
})
