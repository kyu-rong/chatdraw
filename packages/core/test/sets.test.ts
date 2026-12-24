import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Session, buildScene, emptyDoc, docSchema, execute, groupBoxes, insideNode, titleOf, boxOf, areaOf, type Command, type Doc } from '../src/index.ts'
import { ai, me } from './helpers.ts'

test('벤 다이어그램의 항목은 속한 원들이 겹치는 곳에만 놓인다', () => {
  const inPlace = (doc: Doc) => {
    const circles = Object.values(doc.nodes).filter((n) => n.set)
    const items = Object.values(doc.nodes).filter((n) => n.in)
    for (const n of items) {
      const { x, y, w, h } = boxOf(n)
      for (const c of circles)
        for (const p of [
          [x, y],
          [x + w, y],
          [x, y + h],
          [x + w, y + h],
        ] as [number, number][])
          assert.equal(insideNode(c, p), n.in!.includes(c.id), `${n.id} / ${c.id}`)
      for (const o of [...items.filter((o) => o.id < n.id).map(boxOf), ...circles.map(titleOf)]) assert.ok(x >= o.x + o.w || o.x >= x + w || y >= o.y + o.h || o.y >= y + h, n.id)
    }
  }
  const every = [['a'], ['b'], ['c'], ['a', 'b'], ['a', 'c'], ['b', 'c'], ['a', 'b', 'c']]
  const s = new Session(emptyDoc({ template: 'venn' }))
  s.submit(ai, [
    ...['a', 'b', 'c'].map((id): Command => ({ type: 'add_set', id, label: '고객이 원하는 것' })),
    ...every.flatMap((sets) => [0, 1, 2].map((i): Command => ({ type: 'add_node', id: `${sets.join('')}${i}`, label: i ? '사용자 인터뷰' : '여러 부서가 함께 정하는 분기별 목표', in: sets }))),
  ])
  inPlace(s.doc)
  docSchema.parse(s.doc)
  // 속한 원을 바꾸면 자리도 바뀐다.
  s.submit(ai, [{ type: 'update_node', id: 'a1', in: ['b', 'c'] }])
  inPlace(s.doc)

  // 사람이 옮긴 원은 그대로 두고 새 항목만 넣는다.
  const { x, y } = s.doc.nodes['a']!
  s.submit(me, [{ type: 'move_node', id: 'a', x: x - 10, y }])
  const before = s.doc.nodes
  s.submit(ai, [
    { type: 'remove', id: 'a2' },
    { type: 'add_node', id: 'new', label: '새 항목', in: ['a'] },
  ])
  inPlace({ ...s.doc, nodes: { a: s.doc.nodes['a']!, b: s.doc.nodes['b']!, c: s.doc.nodes['c']!, new: s.doc.nodes['new']! } })
  for (const n of Object.values(before)) if (n.id !== 'a2') assert.equal(s.doc.nodes[n.id], n)

  // 원을 지우면 항목은 남고 소속만 사라진다.
  s.submit(me, [{ type: 'remove', id: 'a' }])
  assert.deepEqual(s.doc.nodes['ab1']!.in, ['b'])
  assert.throws(() => s.submit(ai, [{ type: 'add_node', id: 'z', label: 'Z' }]), /Circles: b, c/)
  assert.throws(
    () =>
      execute(
        emptyDoc({ template: 'venn' }),
        ['a', 'b', 'c', 'd'].map((id): Command => ({ type: 'add_set', id, label: id })),
        ai,
      ),
    /at most 3/,
  )
})

test('벤 다이어그램 여러 개를 한 장에 나란히 그리고, 강조한 부분만 색칠한다', () => {
  const joins: Record<string, string[][]> = { INNER: [['c', 'o']], LEFT: [['c'], ['c', 'o']], RIGHT: [['o'], ['c', 'o']], FULL: [['c'], ['o'], ['c', 'o']] }
  const figure = (name: string): Command[] => [
    { type: 'add_group', id: name, label: `${name} JOIN`, note: '짝이 있는 것만 보여 준다' },
    ...['c', 'o'].map((id): Command => ({ type: 'add_set', id: name + id, label: id, group: name })),
    ...[['c'], ['o'], ['c', 'o']].map((sets): Command => ({
      type: 'add_node',
      id: `${name}-${sets.join('')}`,
      label: '주문한 고객',
      in: sets.map((v) => name + v),
      emphasis: joins[name]!.some((a) => a.join() === sets.join()),
    })),
  ]
  const apart = (doc: Doc) => {
    const boxes = [...groupBoxes(doc).values()]
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h)))
    return boxes.length
  }
  const s = new Session(emptyDoc({ template: 'venn' }))
  s.submit(ai, ['INNER', 'LEFT', 'RIGHT'].flatMap(figure))
  assert.equal(apart(s.doc), 3)
  docSchema.parse(s.doc)
  for (const n of Object.values(s.doc.nodes)) assert.ok(n.group && n.id.startsWith(n.group))
  const areas = buildScene(s.doc)
    .shapes.filter((x) => x.kind === 'area')
    .map((x) => x.id)
  assert.deepEqual(areas.sort(), ['area:INNERc,INNERo', 'area:LEFTc', 'area:LEFTc,LEFTo', 'area:RIGHTc,RIGHTo', 'area:RIGHTo'])

  // 색칠한 넓이를 합치면 원 두 개를 합친 넓이와 같다.
  const size = (loops: [number, number][][]) =>
    Math.abs(
      loops.flat(0).reduce(
        (sum, loop) =>
          sum +
          loop.reduce((a, p, i) => {
            const q = loop[(i + 1) % loop.length]!
            return a + (p[0] * q[1] - q[0] * p[1]) / 2
          }, 0),
        0,
      ),
    )
  const pair = ['LEFTc', 'LEFTo'].map((id) => s.doc.nodes[id]!)
  const [only, both] = [size(areaOf(pair, ['LEFTc'])), size(areaOf(pair, ['LEFTc', 'LEFTo']))]
  assert.ok(Math.abs(only + both - Math.PI * (pair[0]!.w! / 2) ** 2) < 200, `${only} ${both}`)

  // 사람이 하나를 옮긴 뒤에도 새 그림은 겹치지 않는 자리에 통째로 들어간다.
  s.submit(me, [{ type: 'move_node', id: 'INNERc', x: s.doc.nodes['INNERc']!.x - 5, y: s.doc.nodes['INNERc']!.y }])
  const before = s.doc.nodes
  s.submit(ai, figure('FULL'))
  assert.equal(apart(s.doc), 4)
  for (const n of Object.values(before)) assert.equal(s.doc.nodes[n.id], n)

  s.submit(ai, [{ type: 'remove', id: 'LEFT' }])
  assert.ok(!Object.keys(s.doc.nodes).some((id) => id.startsWith('LEFT')))
  s.submit(me, [{ type: 'remove', id: 'RIGHT' }])
  assert.ok(s.doc.nodes['RIGHTc']!.pinned && !s.doc.nodes['RIGHTc']!.group)
})
