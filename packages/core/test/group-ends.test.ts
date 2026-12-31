import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CommandError, buildScene, docSchema, emptyDoc, execute, flaws, groupBoxes, routeEdges, sampleDoc, templates, visible, type Command, type Doc } from '../src/index.ts'
import { SCREEN } from '../src/layout/spacing.ts'
import { ai, me } from './helpers.ts'

const node = (id: string, group?: string): Command => ({ type: 'add_node', id, label: id, ...(group && { group }) })
const link = (from: string, to: string): Command => ({ type: 'connect', from, to })
/** People above an agent, a bar of context below it, its sources under that, and tools outside */
const team: Command[] = [
  { type: 'add_group', id: 'team', label: 'Team' },
  { type: 'add_group', id: 'agent', label: 'Agent', parent: 'team' },
  { type: 'add_group', id: 'tools', label: 'Tools' },
  ...['member', 'lead'].map((id) => node(id, 'team')),
  ...['judge', 'run', 'notify'].map((id) => node(id, 'agent')),
  { type: 'add_node', id: 'context', label: 'Context', group: 'team', scale: 'wide' },
  ...['s1', 's2', 's3', 's4', 's5'].map((id) => node(id, 'team')),
  node('mcp'),
  ...['t1', 't2', 't3', 't4'].map((id) => node(id, 'tools')),
  link('member', 'agent'),
  link('lead', 'agent'),
  link('context', 'agent'),
  ...['s1', 's2', 's3', 's4', 's5'].map((id) => link(id, 'context')),
  link('agent', 'mcp'),
  link('mcp', 'tools'),
  link('context', 'tools'),
]
const draw = (...commands: Command[]) => execute(emptyDoc({ template: 'cloud' }), commands, ai)
const border = (doc: Doc, id: string, [x, y]: readonly number[]) => {
  const b = groupBoxes(doc).get(id)!
  const inside = x! >= b.x - 1 && x! <= b.x + b.w + 1 && y! >= b.y - 1 && y! <= b.y + b.h + 1
  return inside && [x! - b.x, b.x + b.w - x!, y! - b.y, b.y + b.h - y!].some((d) => Math.abs(d) <= 1)
}

test('an arrow ends on the border of the group it points to', () => {
  const doc = draw(...team)
  const routes = routeEdges(doc)
  for (const e of Object.values(doc.edges)) {
    const points = routes.get(e.id)!
    if (doc.groups[e.to]) assert.ok(border(doc, e.to, points.at(-1)!), `${e.id} misses ${e.to}`)
    if (doc.groups[e.from]) assert.ok(border(doc, e.from, points[0]!), `${e.id} misses ${e.from}`)
  }
  assert.equal(routes.get('member-agent')!.length, 2)
  assert.equal(flaws(doc), 0)
  docSchema.parse(JSON.parse(JSON.stringify(doc)))
})

test('a diagram with a bar is wider than tall, and keeps the order it was written in', () => {
  const doc = draw(...team)
  const { w, h } = buildScene(doc).bounds
  assert.ok(w / h > 1.5, `${w} x ${h}`)
  assert.ok(Math.min(1, SCREEN.w / w, SCREEN.h / h) > 0.7)
  const y = (id: string) => doc.nodes[id]!.y
  assert.ok(y('member') < y('judge') && y('judge') < y('context') && y('context') < y('s1'))
  // Nothing connects these, so they stay side by side.
  assert.equal(new Set(['judge', 'run', 'notify'].map(y)).size, 1)
})

test('an arrow cannot join a group to what is in it, to a section, or in a sequence', () => {
  const doc = draw(...team)
  for (const [from, to] of [
    ['judge', 'agent'],
    ['team', 'run'],
    ['agent', 'team'],
    ['agent', 'agent'],
  ] as const)
    assert.throws(() => execute(doc, [link(from, to)], ai), CommandError, `${from} to ${to}`)
  assert.throws(() => execute(doc, [{ type: 'add_section', id: 'other', label: 'Other', template: 'flowchart' }, link('mcp', 'other')], ai), /section/)
  assert.throws(() => execute(emptyDoc({ template: 'sequence' }), [node('a'), { type: 'add_group', id: 'g', label: 'G' }, node('b', 'g'), link('a', 'g')], ai), CommandError)
})

test('arrows of a group go when the group is removed, and reach its card when it is folded', () => {
  const doc = draw(...team)
  const folded = visible(execute(doc, [{ type: 'update_group', id: 'agent', folded: true }], me))
  assert.equal(folded.edges['member-agent']!.to, 'agent')
  assert.ok(folded.nodes['agent'])
  const freed = execute(doc, [{ type: 'remove', id: 'agent' }], me)
  assert.ok(freed.nodes['judge'])
  assert.ok(Object.values(freed.edges).every((e) => e.from !== 'agent' && e.to !== 'agent'))
})

test('a person can color a group, and change how large a box is', () => {
  const doc = draw(...team)
  const colored = execute(doc, [{ type: 'update_group', id: 'agent', fill: '#aabbcc' }], me)
  assert.equal(colored.groups['agent']!.fill, '#aabbcc')
  assert.equal(execute(colored, [{ type: 'update_group', id: 'agent', fill: null }], me).groups['agent']!.fill, undefined)
  assert.equal(execute(doc, [{ type: 'update_node', id: 'mcp', scale: 'large' }], me).nodes['mcp']!.scale, 'large')
})

test('tidying lays out again what was moved by hand, and changes nothing but positions', () => {
  const doc = draw(...team)
  const messy = execute(
    doc,
    [
      { type: 'update_node', id: 'judge', x: 900, y: 900 },
      { type: 'update_edge', id: 'mcp-tools', sides: { from: 'l' } },
    ],
    me,
  )
  for (const actor of [me, ai]) {
    const tidied = execute(messy, [{ type: 'tidy' }], actor)
    const places = (d: Doc) => Object.values(d.nodes).map((n) => [n.id, n.label, n.x, n.y, n.pinned])
    assert.deepEqual(places(tidied), places(doc))
    assert.deepEqual(tidied.edges, doc.edges)
  }
})

test('tidying works in every structure, also a free one', () => {
  for (const template of Object.keys(templates)) {
    const doc = sampleDoc(template)
    const [id] = Object.keys(doc.nodes)
    const messy = execute(doc, [{ type: 'update_node', id: id!, x: 5000, y: 5000 }], me)
    const tidied = execute(messy, [{ type: 'tidy' }], me)
    assert.ok(buildScene(tidied).bounds.w < 3000, template)
    assert.equal(flaws(tidied), 0, template)
  }
})

test('someone who asks and gets an answer stays above the bar', () => {
  const doc = draw(...team, link('agent', 'member'))
  assert.ok(doc.nodes['member']!.y < doc.nodes['judge']!.y)
})

test('an arrow can be drawn two-way or as a failure path in one command', () => {
  const doc = draw(node('a'), node('b'), { ...link('a', 'b'), heads: 'both', dashed: true, stroke: 'red' } as Command)
  const { heads, dashed, stroke } = doc.edges['a-b']!
  assert.deepEqual({ heads, dashed, stroke }, { heads: 'both', dashed: true, stroke: 'red' })
})

test('after a person moved a box, a new box can have an arrow to a group', () => {
  let doc = execute(
    emptyDoc({ template: 'cloud' }),
    [
      { type: 'add_group', id: 'kitchen', label: 'Kitchen' },
      { type: 'add_node', id: 'oven', label: 'Oven', group: 'kitchen' },
      { type: 'add_node', id: 'guest', label: 'Guest' },
    ],
    ai,
  )
  doc = execute(doc, [{ type: 'update_node', id: 'guest', x: -500, y: 0 }], me)
  doc = execute(
    doc,
    [
      { type: 'add_node', id: 'waiter', label: 'Waiter' },
      { type: 'connect', from: 'guest', to: 'waiter' },
      { type: 'connect', from: 'waiter', to: 'kitchen' },
    ],
    ai,
  )
  assert.ok(doc.nodes['waiter'])
})
