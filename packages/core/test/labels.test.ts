import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildScene, pointAt, routeEdges, zoneBoxes, type Doc, type Shape } from '../src/index.ts'
import { me, web } from './helpers.ts'

const inside = (b: { x: number; y: number; w: number; h: number }, x: number, y: number) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h
const fillsOf = (shape: Shape) => shape.prims.flatMap((p) => (p.kind === 'path' && p.fill ? [{ d: p.d, fill: p.fill }] : []))

/** Samples the background of labels and counts the points whose color differs from the area underneath. */
function mismatches(doc: Doc) {
  const { shapes, theme } = buildScene(doc)
  const frames = shapes.filter((s) => s.kind === 'zone' || (s.kind === 'group' && !doc.nodes[s.id]))
  let [wrong, mixed] = [0, 0]
  for (const edge of shapes.filter((s) => s.kind === 'edge')) {
    const backs = fillsOf(edge).map(({ d, fill }) => {
      const [x, y, w, h] = d.match(/-?[\d.]+/g)!.map(Number)
      return { x: x!, y: y!, w: w!, h: h!, fill }
    })
    if (!backs.length) continue
    const [whole] = backs
    const seen = new Set<string>()
    for (let i = 0.5; i < 20; i++)
      for (let j = 0.5; j < 5; j++) {
        const [x, y] = [whole!.x + (whole!.w * i) / 20, whole!.y + (whole!.h * j) / 5]
        const under = frames.findLast((f) => fillsOf(f).length && inside(f.bounds, x, y))
        const want = under ? fillsOf(under)[0]!.fill : theme.color.paper
        seen.add(want)
        if (backs.findLast((b) => inside(b, x, y))?.fill !== want) wrong++
      }
    if (seen.size > 1) mixed++
  }
  return { wrong, mixed }
}

const pay = () => {
  const s = web()
  s.submit(me, [
    { type: 'add_node', id: 'user', label: 'Customer', zone: 'client' },
    { type: 'add_node', id: 'api', label: 'Payment server', zone: 'service' },
    { type: 'add_node', id: 'pg', label: 'Gateway', zone: 'external' },
    { type: 'add_node', id: 'card', label: 'Card issuer', zone: 'external' },
    { type: 'connect', from: 'user', to: 'api', label: 'Request payment' },
    { type: 'connect', from: 'api', to: 'pg', label: 'Request approval' },
  ])
  // The engine keeps labels off the borders, so a person drags them there.
  const zones = zoneBoxes(s.doc)
  for (const [id, zone] of [
    ['user-api', 'service'],
    ['api-pg', 'external'],
  ] as const) {
    const points = routeEdges(s.doc).get(id)!
    const [x, y] = pointAt(points, 0.5)
    s.submit(me, [{ type: 'update_edge', id, labelAt: { t: 0.5, dx: Math.round(zones.get(zone)!.x - x), dy: Math.round(points[0]![1] - y) - 12 } }])
  }
  return s
}

test('the background of a label matches the area beneath it, even across the edge of an area', () => {
  const { wrong, mixed } = mismatches(pay().doc)
  assert.ok(mixed > 0, 'some label must cross an edge')
  assert.equal(wrong, 0)
})

test('making a zone lighter makes the label backgrounds on it lighter too', () => {
  const s = pay()
  s.submit(me, [
    { type: 'add_node', id: 'friend', label: 'Friend', zone: 'client' },
    { type: 'connect', from: 'user', to: 'friend', label: 'Invite' },
    { type: 'set_zone', id: 'client', fill: '#3366ff', opacity: 50 },
  ])
  const edge = buildScene(s.doc).shapes.find((x) => x.id === 'user-friend')!
  assert.ok(fillsOf(edge).some((b) => b.fill === '#99b3ff'))
})

test('label backgrounds are inset layer by layer, so the color below does not show at the edges', () => {
  const edge = buildScene(pay().doc).shapes.find((x) => x.id === 'api-pg')!
  const [below, above] = fillsOf(edge).map(({ d }) => Number(d.match(/-?[\d.]+/g)![1]))
  assert.ok(below! > above!)
})
