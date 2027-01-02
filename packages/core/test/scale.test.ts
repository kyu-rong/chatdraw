import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CommandError, apart, boxOf, docSchema, emptyDoc, execute, groupBoxes, routeEdges, type Command, type Doc } from '../src/index.ts'
import { ai, me } from './helpers.ts'

const sources = ['slack', 'notion', 'drive', 'policy']
const layer = (scale?: 'wide' | 'large'): Command[] => [
  { type: 'add_group', id: 'from', label: 'Sources' },
  ...sources.map((id): Command => ({ type: 'add_node', id, label: id, group: 'from' })),
  { type: 'add_node', id: 'context', label: 'Context layer', ...(scale && { scale }) },
  { type: 'add_group', id: 'agent', label: 'Agent' },
  { type: 'add_node', id: 'judge', label: 'Judge', group: 'agent' },
  { type: 'add_node', id: 'run', label: 'Run', group: 'agent' },
  ...sources.map((from): Command => ({ type: 'connect', from, to: 'context' })),
  { type: 'connect', from: 'context', to: 'judge' },
  { type: 'connect', from: 'judge', to: 'run' },
]
const clear = (doc: Doc) => {
  const nodes = Object.values(doc.nodes)
  for (const a of nodes) for (const b of nodes) assert.ok(a.id >= b.id || apart(boxOf(a), boxOf(b)), `${a.id} touches ${b.id}`)
  for (const [id, box] of groupBoxes(doc)) for (const n of nodes) assert.ok(n.group === id || apart(boxOf(n), box), `${n.id} touches group ${id}`)
}

test('a wide box spans the row that feeds it, and those arrows run straight down', () => {
  const doc = execute(emptyDoc({ template: 'cloud' }), layer('wide'), ai)
  const row = sources.map((id) => boxOf(doc.nodes[id]!))
  const bar = boxOf(doc.nodes['context']!)
  assert.deepEqual([bar.x, bar.x + bar.w], [Math.min(...row.map((b) => b.x)), Math.max(...row.map((b) => b.x + b.w))])
  for (const e of Object.values(doc.edges)) if (e.to === 'context') assert.equal(routeEdges(doc).get(e.id)!.length, 2, `${e.from} bends`)
  clear(doc)
  assert.deepEqual(docSchema.parse(JSON.parse(JSON.stringify(doc))), doc)
})

test('a box can grow in every structure that has boxes, and its neighbors step back', () => {
  for (const template of ['cloud', 'free', 'flowchart', 'web-service', 'workflow']) {
    const zone = { 'web-service': 'service', workflow: 'process' }[template]
    const boxes = ['a', 'b', 'c', 'd'].map((id): Command => ({ type: 'add_node', id, label: id, ...(zone && { zone }), ...(id === 'b' && { scale: 'large' }) }))
    const doc = execute(emptyDoc({ template }), [...boxes, ...['a>b', 'b>c', 'b>d'].map((e): Command => ({ type: 'connect', from: e[0]!, to: e[2]! }))], ai)
    assert.ok(boxOf(doc.nodes['b']!).h > boxOf(doc.nodes['a']!).h, template)
    clear(doc)
  }
})

test('a copy of a large box leaves the boxes around it where they are', () => {
  const at = { order: 0, kitchen: 240, table: 568 }
  const doc = execute(
    emptyDoc({ template: 'free' }),
    Object.entries(at).map(([id, x]): Command => ({ type: 'add_node', id, label: id, x, y: id === 'kitchen' ? -18 : 0, ...(id === 'kitchen' && { scale: 'large' }) })),
    me,
  )
  assert.deepEqual(
    Object.values(doc.nodes).map((n) => [n.x, n.y]),
    [
      [0, 0],
      [240, -18],
      [568, 0],
    ],
  )
  assert.equal(doc.nodes['kitchen']!.scale, 'large')
})

test('a box grows in place where a person arranged the others, and can go back', () => {
  let doc = execute(emptyDoc({ template: 'cloud' }), layer(), ai)
  doc = execute(
    doc,
    Object.values(doc.nodes).map((n): Command => ({ type: 'update_node', id: n.id, x: n.x, y: n.y })),
    me,
  )
  for (const scale of ['large', 'wide'] as const) {
    const big = execute(doc, [{ type: 'update_node', id: 'context', scale }], ai)
    const area = (d: Doc) => boxOf(d.nodes['context']!).w * boxOf(d.nodes['context']!).h
    assert.ok(area(big) > area(doc))
    clear(big)
    const back = execute(big, [{ type: 'update_node', id: 'context', scale: 'normal' }], ai)
    assert.equal(back.nodes['context']!.scale, undefined)
    assert.equal(boxOf(back.nodes['context']!).h, 72)
  }
})

test('a bar does not cut through a group beside it', () => {
  let doc = execute(emptyDoc({ template: 'cloud' }), layer(), ai)
  const spots = { slack: [0, 0], notion: [220, 0], drive: [440, 0], policy: [660, 0], context: [220, 400], judge: [660, 300], run: [660, 440] } as const
  doc = execute(
    doc,
    Object.entries(spots).map(([id, [x, y]]): Command => ({ type: 'update_node', id, x, y })),
    me,
  )
  const next = execute(
    doc,
    [
      { type: 'update_node', id: 'context', scale: 'wide' },
      { type: 'update_node', id: 'judge', scale: 'large' },
    ],
    ai,
  )
  clear(next)
  assert.equal(next.nodes['run']!.y - boxOf(next.nodes['judge']!).y - boxOf(next.nodes['judge']!).h, 68)
})

test('a box added later also reaches the bar', () => {
  const doc = execute(
    emptyDoc({ template: 'free' }),
    [
      ...sources.map((id, col): Command => ({ type: 'add_node', id, label: id, cell: { col, row: 0 } })),
      { type: 'add_node', id: 'bar', label: 'Bar', scale: 'wide', cell: { col: 1, row: 1 } },
      ...sources.map((from): Command => ({ type: 'connect', from, to: 'bar' })),
    ],
    ai,
  )
  const more = execute(
    doc,
    [
      { type: 'add_node', id: 'etc', label: 'Etc', cell: { col: 4, row: 0 } },
      { type: 'connect', from: 'etc', to: 'bar' },
    ],
    ai,
  )
  assert.ok(boxOf(more.nodes['bar']!).w > boxOf(doc.nodes['bar']!).w)
  clear(more)
})

test('sizes are refused where the structure decides them', () => {
  assert.throws(() => execute(emptyDoc({ template: 'sequence' }), [{ type: 'add_node', id: 'a', label: 'A', scale: 'large' }], ai), CommandError)
  assert.throws(() => execute(emptyDoc({ template: 'workflow' }), [{ type: 'add_node', id: 'a', label: 'A', zone: 'process', scale: 'wide' }], ai), /large/)
})

test('nothing touches the border of a group that stands out', () => {
  const doc = execute(
    emptyDoc({ template: 'free' }),
    [
      { type: 'add_group', id: 'agent', label: 'Agent', emphasis: true, fill: 'green' },
      { type: 'add_node', id: 'member', label: 'Member', cell: { col: 0, row: 0 } },
      { type: 'add_node', id: 'judge', label: 'Judge', group: 'agent', cell: { col: 0, row: 1 } },
      { type: 'add_node', id: 'context', label: 'Context', cell: { col: 0, row: 2 } },
    ],
    ai,
  )
  const box = groupBoxes(doc).get('agent')!
  assert.ok(box.y - boxOf(doc.nodes['member']!).y - 72 >= 32 && doc.nodes['context']!.y - box.y - box.h >= 32)
})

test('with a large box, tidying again changes nothing and adding a box keeps the columns', () => {
  const boxes = [
    ['web', 'edge'],
    ['order', 'service'],
    ['pay', 'service'],
    ['db', 'data'],
  ] as const
  const links = ['web>order', 'order>pay', 'order>db'].map((e): Command => ({ type: 'connect', from: e.split('>')[0]!, to: e.split('>')[1]! }))
  let doc = execute(
    emptyDoc({ template: 'web-service' }),
    [...boxes.map(([id, zone]): Command => ({ type: 'add_node', id, label: id, zone, ...(id === 'order' && { scale: 'large' }) })), ...links],
    ai,
  )
  doc = execute(
    doc,
    [
      { type: 'add_node', id: 'log', label: 'log', zone: 'data' },
      { type: 'connect', from: 'pay', to: 'log' },
    ],
    ai,
  )
  const middle = (id: string) => boxOf(doc.nodes[id]!).x + boxOf(doc.nodes[id]!).w / 2
  assert.equal(middle('order'), middle('pay'))
  assert.equal(middle('db'), middle('log'))
  const once = execute(doc, [{ type: 'tidy' }], me)
  assert.deepEqual(execute(once, [{ type: 'tidy' }], me).nodes, once.nodes)
})

test('tidying again does not push a box outside the lanes further away from a large one', () => {
  let doc = execute(
    emptyDoc({ template: 'workflow' }),
    [
      { type: 'add_node', id: 'order', label: 'Order', zone: 'process' },
      { type: 'add_node', id: 'cake', label: 'Cake', zone: 'output', scale: 'large' },
    ],
    ai,
  )
  doc = execute(doc, [{ type: 'add_node', id: 'note', label: 'Note', x: -400, y: -100 }], me)
  const once = execute(doc, [{ type: 'tidy' }], me)
  assert.deepEqual(execute(once, [{ type: 'tidy' }], me).nodes, once.nodes)
})
