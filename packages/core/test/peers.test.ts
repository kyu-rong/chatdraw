import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyDoc, execute, groupBoxes, type Box, type Chosen, type Command, type Doc } from '../src/index.ts'
import { ai, noOverlap } from './helpers.ts'

const group = (id: string, parent?: string, line?: 'dashed'): Command => ({ type: 'add_group', id, label: id, ...(parent && { parent }), ...(line && { line }) })
const node = (id: string, label: string, at: string): Command => ({ type: 'add_node', id, label, group: at })
const link = (from: string, to: string): Command => ({ type: 'connect', from, to })
/** A zone with a public and a private part. The second one holds copies, and arrows run between the zones. */
const zone = (z: string, line: 'dashed' | undefined, ...more: Command[]) => [
  group(`zone-${z}`, 'vpc', line),
  group(`public-${z}`, `zone-${z}`),
  group(`private-${z}`, `zone-${z}`),
  node(`nat-${z}`, 'NAT', `public-${z}`),
  node(`app-${z}`, 'App', `private-${z}`),
  node(`cache-${z}`, 'Cache', `private-${z}`),
  ...more,
]
const system = (line: 'dashed' | undefined = 'dashed', name = (label: string) => label): Command[] =>
  [
    group('vpc'),
    ...zone('a', line, node('db-a', 'Database', 'private-a')),
    ...zone('b', line, node('db-b', 'Database copy', 'private-b')),
    ...zone('c', line),
    node('lb', 'Load balancer', 'vpc'),
    ...['a', 'b', 'c'].flatMap((z) => [link('lb', `app-${z}`), link(`app-${z}`, 'cache-a'), link(`app-${z}`, 'db-a')]).filter((c) => !('from' in c && c.from === c.to)),
    link('db-a', 'db-b'),
    link('cache-a', 'cache-b'),
  ].map((c) => ('label' in c && c.label ? { ...c, label: name(c.label) } : c) as Command)
const draw = (commands: Command[], chosen?: Chosen) => execute(emptyDoc({ template: 'cloud' }), commands, ai, chosen)
const middle = (doc: Doc, id: string, base: string) => {
  const [n, z] = [doc.nodes[id]!, doc.nodes[base]!]
  return [n.x - z.x, n.y - z.y]
}

test('zones that hold the same things stand side by side, with the same roles at the same place in each', () => {
  const doc = draw(system())
  const boxes = groupBoxes(doc)
  const [a, b, c] = ['a', 'b', 'c'].map((z) => boxes.get(`zone-${z}`)!) as unknown as [Box, Box, Box]
  assert.ok((a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y))
  assert.ok(a.x + a.y < b.x + b.y && b.x + b.y < c.x + c.y, 'in the order they were added')
  for (const z of ['b', 'c']) for (const role of ['app', 'cache']) assert.deepEqual(middle(doc, `${role}-${z}`, `nat-${z}`), middle(doc, `${role}-a`, 'nat-a'))
  // Zone c has no database, and nothing takes its place.
  const away = middle(doc, 'db-a', 'nat-a')
  assert.ok(!Object.keys(doc.nodes).some((id) => id.endsWith('-c') && String(middle(doc, id, 'nat-c')) === String(away)))
})

test('groups without a dashed line, or with other things in them, are arranged by their arrows as before', () => {
  const doc = draw([
    group('one', undefined, 'dashed'),
    group('two', undefined, 'dashed'),
    node('app', 'App', 'one'),
    node('web', 'Web', 'one'),
    node('mail', 'Mail', 'two'),
    node('bill', 'Billing', 'two'),
    link('app', 'mail'),
    link('web', 'app'),
  ])
  const [one, two] = ['one', 'two'].map((id) => groupBoxes(doc).get(id)!) as unknown as [Box, Box]
  assert.ok(two.x >= one.x + one.w)
})

test('a drawing keeps the zones of its outline, whatever the names turn out to be', () => {
  const chosen: Chosen = new Map()
  const outline = draw(
    system('dashed', () => 'Group'),
    chosen,
  )
  const doc = draw(system(), chosen)
  const order = (d: Doc) => ['a', 'b', 'c'].map((z) => groupBoxes(d).get(`zone-${z}`)!).map(({ x, y }, i, all) => [Math.sign(x - all[0]!.x), Math.sign(y - all[0]!.y), i])
  assert.deepEqual(order(doc), order(outline))
  for (const z of ['b', 'c']) assert.deepEqual(middle(doc, `app-${z}`, `nat-${z}`), middle(doc, 'app-a', 'nat-a'))
})

test('an outline does not take different places for the same just because their names are still missing', () => {
  const chosen: Chosen = new Map()
  draw(
    [
      group('main', undefined, 'dashed'),
      group('spare', undefined, 'dashed'),
      node('gateway', 'Name', 'main'),
      node('orders', 'Name', 'main'),
      node('files', 'Name', 'spare'),
      node('mail', 'Name', 'spare'),
    ],
    chosen,
  )
  assert.equal(chosen.get(undefined)!.plan!.twins!.size, 0)
})

test('every box gets a place of its own when a region has more zones than the one before it', () => {
  const doc = draw([
    group('main', undefined, 'dashed'),
    group('zone-1a', 'main', 'dashed'),
    node('app-1a', 'App', 'zone-1a'),
    group('spare', undefined, 'dashed'),
    group('zone-2a', 'spare', 'dashed'),
    node('app-2a', 'App', 'zone-2a'),
    group('zone-2b', 'spare', 'dashed'),
    node('app-2b', 'App', 'zone-2b'),
  ])
  noOverlap(doc)
  const [main, spare] = ['main', 'spare'].map((id) => groupBoxes(doc).get(id)!) as unknown as [Box, Box]
  assert.ok(spare.x >= main.x + main.w || spare.y >= main.y + main.h)
})

test('a bar over all zones is as wide as they are, also with nothing outside the network', () => {
  const zones = ['a', 'b', 'c']
  const doc = draw([
    group('vpc'),
    ...zones.flatMap((z) => [group(`zone-${z}`, 'vpc', 'dashed'), node(`app-${z}`, 'App', `zone-${z}`), node(`db-${z}`, 'Database', `zone-${z}`), link(`app-${z}`, `db-${z}`)]),
    { type: 'add_node', id: 'lb', label: 'Load balancer', group: 'vpc', scale: 'wide' },
    ...zones.map((z) => link('lb', `zone-${z}`)),
  ])
  const boxes = groupBoxes(doc)
  const [a, c, lb] = [boxes.get('zone-a')!, boxes.get('zone-c')!, doc.nodes['lb']!]
  assert.deepEqual([lb.x, lb.x + lb.w!], [a.x, c.x + c.w])
  assert.ok(lb.y < a.y)
})

test('a box goes right below the only one that leads to it, also when the places around them leave it further off', () => {
  const rooms = ['a', 'b', 'c', 'd']
  const doc = draw([
    { type: 'add_node', id: 'reader', label: 'Reader app' },
    group('city'),
    node('gate', 'Nearest branch', 'city'),
    group('north', 'city', 'dashed'),
    group('south', 'city', 'dashed'),
    group('hall', 'north'),
    node('door', 'Front door', 'hall'),
    ...rooms.flatMap((r) => [group(`room-${r}`, 'hall', 'dashed'), node(`desk-${r}`, 'Loans', `room-${r}`), link('door', `desk-${r}`)]),
    node('loans', 'Loans', 'south'),
    node('shelf', 'Shelf cache', 'south'),
    ...['north', 'south'].flatMap((b) => [
      ...['Members', 'Events', 'Late fees', 'History'].map((label) => node(`${b}-${label}`, label, b)),
      link(`${b}-Events`, `${b}-Late fees`),
      link(`${b}-Late fees`, `${b}-History`),
    ]),
    link('gate', 'door'),
    link('hall', 'north-Members'),
    link('hall', 'north-Events'),
    ...['shelf', 'south-Members', 'south-Events'].map((to) => link('loans', to)),
  ])
  const [loans, shelf] = [doc.nodes['loans']!, doc.nodes['shelf']!]
  assert.ok(shelf.y > loans.y)
  assert.equal(shelf.x, loans.x)
})
