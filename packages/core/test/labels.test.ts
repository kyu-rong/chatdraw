import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildScene, type Doc, type Shape } from '../src/index.ts'
import { me, web } from './helpers.ts'

const inside = (b: { x: number; y: number; w: number; h: number }, x: number, y: number) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h
const fillsOf = (shape: Shape) => shape.prims.flatMap((p) => (p.kind === 'path' && p.fill ? [{ d: p.d, fill: p.fill }] : []))

/** 이름의 바탕을 여러 점에서 재어, 그 자리에 깔린 면과 색이 다른 점의 수를 센다. */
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
    { type: 'add_node', id: 'user', label: '고객', zone: 'client' },
    { type: 'add_node', id: 'api', label: '결제 서버', zone: 'service' },
    { type: 'add_node', id: 'pg', label: 'PG사', zone: 'external' },
    { type: 'add_node', id: 'card', label: '카드사', zone: 'external' },
    { type: 'connect', from: 'user', to: 'api', label: '결제 요청' },
    { type: 'connect', from: 'api', to: 'pg', label: '승인 요청' },
  ])
  return s
}

test('선 이름의 바탕은 면의 가장자리에 걸쳐도 깔린 면과 색이 같다', () => {
  const { wrong, mixed } = mismatches(pay().doc)
  assert.ok(mixed > 0, '가장자리에 걸친 이름이 있어야 한다')
  assert.equal(wrong, 0)
})

test('영역을 옅게 하면 그 위에 있는 이름의 바탕도 함께 옅어진다', () => {
  const s = pay()
  s.submit(me, [{ type: 'set_zone', id: 'client', fill: '#3366ff', opacity: 50 }])
  const edge = buildScene(s.doc).shapes.find((x) => x.id === 'user-api')!
  assert.ok(fillsOf(edge).some((b) => b.fill === '#99b3ff'))
})

test('이름의 바탕은 가장자리에 아래 색이 비치지 않게 겹칠수록 안쪽에 깐다', () => {
  const edge = buildScene(pay().doc).shapes.find((x) => x.id === 'api-pg')!
  const [below, above] = fillsOf(edge).map(({ d }) => Number(d.match(/-?[\d.]+/g)![1]))
  assert.ok(below! > above!)
})
