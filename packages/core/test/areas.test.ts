import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CommandError, boxOf, emptyDoc, execute, groupBoxes, type Box, type Command, type Doc } from '../src/index.ts'
import { ai, me } from './helpers.ts'

const area = (id: string, box: Box, parent?: string): Command => ({ type: 'add_group', id, label: id, box, ...(parent && { parent }) })
const vpc = { x: 0, y: 0, w: 900, h: 600 }
const zone = { x: 40, y: 80, w: 560, h: 480 }
const by = (doc: Doc, ...commands: Command[]) => execute(doc, commands, me)
const empty = () => by(emptyDoc(), area('vpc', vpc), area('zone', zone, 'vpc'))
const holds = (a: Box, b: Box) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h

test('an area stays where a person drew it, and grows when its contents need more room', () => {
  const doc = empty()
  assert.deepEqual(groupBoxes(doc).get('vpc'), vpc)
  const next = by(doc, { type: 'add_node', id: 'far', label: 'Far', group: 'zone', x: 1000, y: 300 })
  const boxes = groupBoxes(next)
  assert.ok(boxes.get('zone')!.w > zone.w)
  assert.ok(holds(boxes.get('vpc')!, boxes.get('zone')!))
})

test('the AI draws inside an area that a person left empty, and does not move it', () => {
  const doc = execute(
    empty(),
    [
      { type: 'add_node', id: 'api', label: 'API', group: 'zone' },
      { type: 'add_node', id: 'db', label: 'DB', group: 'zone' },
      { type: 'add_node', id: 'user', label: 'User' },
      { type: 'connect', from: 'api', to: 'db' },
      { type: 'connect', from: 'user', to: 'api' },
    ],
    ai,
  )
  const boxes = groupBoxes(doc)
  assert.deepEqual([boxes.get('vpc'), boxes.get('zone')], [vpc, zone])
  const user = boxOf(doc.nodes['user']!)
  assert.ok(user.x >= vpc.x + vpc.w || user.x + user.w <= vpc.x || user.y >= vpc.y + vpc.h || user.y + user.h <= vpc.y, 'the box outside is outside')
})

test('a group can go into another one, but not into itself or into what it contains', () => {
  const doc = by(empty(), area('other', { x: 1000, y: 0, w: 300, h: 300 }))
  assert.equal(by(doc, { type: 'update_group', id: 'other', parent: 'vpc' }).groups['other']!.parent, 'vpc')
  assert.equal(by(doc, { type: 'update_group', id: 'zone', parent: null }).groups['zone']!.parent, undefined)
  for (const parent of ['vpc', 'zone']) assert.throws(() => by(doc, { type: 'update_group', id: 'vpc', parent }), CommandError)
})

test('folding an area and opening it again changes nothing', () => {
  const doc = by(empty(), { type: 'add_node', id: 'api', label: 'API', group: 'zone', x: 100, y: 200 })
  const folded = by(doc, { type: 'update_group', id: 'zone', folded: true })
  assert.deepEqual(groupBoxes(by(folded, { type: 'update_group', id: 'zone', folded: false })), groupBoxes(doc))
})
