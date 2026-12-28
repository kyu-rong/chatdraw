import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Session, boxOf, buildScene, emptyDoc, routeEdges, themeOf, zoneBoxes, type Command } from '../src/index.ts'
import { labelsOf } from '../src/routing/labels.ts'
import { ai, me, noOverlap } from './helpers.ts'

const steps: Command[] = [
  { type: 'add_node', id: 'init', label: 'prisma init', note: '처음 한 번, 기본 파일 준비', icon: 'logos:prisma', cell: { col: 0, row: 0 } },
  { type: 'add_node', id: 'dev', label: 'prisma migrate dev', note: '모델을 바꿀 때마다', icon: 'logos:prisma', cell: { col: 1, row: 0 } },
  { type: 'add_node', id: 'db', label: '개발 DB', cell: { col: 1, row: 1 } },
  { type: 'add_node', id: 'app', label: 'App', cell: { col: 2, row: 0 } },
  { type: 'connect', id: 'e', from: 'init', to: 'dev', label: '모델 작성 후' },
  { type: 'connect', id: 'f', from: 'dev', to: 'app', label: 'findMany() 호출' },
]
const linesOf = (s: Session) => buildScene(s.doc).shapes.flatMap((shape) => shape.prims.flatMap((p) => (p.kind === 'text' ? [p.text] : [])))
const center = (s: Session, id: string) => boxOf(s.doc.nodes[id]!).x + boxOf(s.doc.nodes[id]!).w / 2

test('opens the gap between boxes so that a short arrow label stays on one line', () => {
  const s = new Session(emptyDoc({ template: 'free' }))
  s.submit(ai, steps)
  for (const label of ['모델 작성 후', 'findMany() 호출']) assert.ok(linesOf(s).includes(label), label)
  assert.equal(center(s, 'dev'), center(s, 'db'))
  noOverlap(s.doc)

  // A box added later still lands in the column that moved.
  s.submit(ai, [{ type: 'add_node', id: 'log', label: 'Log', cell: { col: 2, row: 1 } }])
  assert.equal(center(s, 'log'), center(s, 'app'))

  // Rewriting a label makes room as well.
  s.submit(ai, [{ type: 'update_edge', id: 'e', label: '모델을 모두 작성한 후' }])
  assert.ok(linesOf(s).includes('모델을 모두 작성한 후'))
})

test('does not move a box the user placed to make room for a label, and leaves no lone word', () => {
  const s = new Session(emptyDoc({ template: 'free' }))
  s.submit(ai, steps.slice(0, 4))
  const { x, y } = s.doc.nodes['dev']!
  s.submit(me, [{ type: 'update_node', id: 'dev', x, y }])
  s.submit(ai, [steps[4]!])
  assert.equal(s.doc.nodes['dev']!.x, x)
  assert.ok(!linesOf(s).includes('후'))
})

test('spreads areas apart until arrow labels between them do not cross their borders', () => {
  const s = new Session(emptyDoc({ template: 'web-service' }))
  s.submit(ai, [
    { type: 'add_node', id: 'app', label: 'App', zone: 'client' },
    { type: 'add_node', id: 'api', label: 'API', zone: 'edge' },
    { type: 'add_node', id: 'orders', label: 'Orders', zone: 'service' },
    { type: 'add_node', id: 'kitchen', label: 'Kitchen', zone: 'client' },
    { type: 'add_node', id: 'dispatch', label: 'Dispatch', zone: 'service' },
    { type: 'connect', from: 'app', to: 'api', label: 'Places order' },
    { type: 'connect', from: 'api', to: 'orders', label: 'Creates order' },
    { type: 'connect', from: 'orders', to: 'kitchen', label: 'Sends to restaurant' },
    { type: 'connect', from: 'kitchen', to: 'dispatch', label: 'Food ready' },
  ])
  const labels = [...labelsOf(s.doc, routeEdges(s.doc), themeOf('clean')).values()]
  assert.equal(labels.length, 4)
  for (const l of labels) for (const z of zoneBoxes(s.doc).values()) assert.ok(l.x + l.w <= z.x || l.x >= z.x + z.w || (l.x >= z.x && l.x + l.w <= z.x + z.w), l.lines.join(' '))
})
