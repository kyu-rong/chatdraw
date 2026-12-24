import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boxOf, buildScene, commandSchema, emptyDoc, execute, insideNode, portOf, stacked, toSvg, type Command, type Doc, type Node } from '../src/index.ts'

const me = { kind: 'human', id: 'u', name: '' } as const
const run = (doc: Doc, ...commands: Command[]) => execute(doc, commands, me)
const shape = (id: string, x: number, more = {}): Command => ({ type: 'draw_node', id, label: '', x, y: 0, w: 100, h: 60, ...more })
const order = (doc: Doc) => stacked(doc).map((n) => n.id).join('')

test('돌린 도형은 모서리까지 감싸는 네모를 차지한다', () => {
  const doc = run(emptyDoc(), shape('a', 0, { angle: 90 }))
  const box = boxOf(doc.nodes['a']!)
  assert.deepEqual([box.x, box.y, box.w, box.h].map(Math.round), [20, -20, 60, 100])
  assert.ok(insideNode(doc.nodes['a']!, [50, -15]))
  assert.ok(!insideNode(doc.nodes['a']!, [5, 30]))
})

test('연결점은 도형과 각도에 상관없이 실제 테두리에 놓인다', () => {
  for (const kind of ['rect', 'ellipse', 'diamond'] as const) {
    for (const angle of [0, 30, 90, 200]) {
      const node = { id: 'n', label: '', x: 0, y: 0, w: 200, h: 120, shape: kind, angle, corners: 'sharp' } as Node
      for (const side of ['l', 'r', 't', 'b'] as const) {
        const p = portOf(node, side, 9)
        assert.ok(insideNode(node, p, 0.5) && !insideNode(node, p, -0.5), `${kind} ${angle} ${side}`)
      }
    }
  }
})

test('순서를 한 단계 옮기면 실제로 겹친 다음 도형을 넘어간다', () => {
  let doc = run(emptyDoc(), shape('a', 0), shape('b', 900), shape('c', 50))
  doc = run(doc, { type: 'reorder', ids: ['a'], to: 'up' })
  assert.equal(order(doc), 'bca')
  assert.equal(run(doc, { type: 'reorder', ids: ['a'], to: 'up' }), doc)
  assert.equal(order(run(doc, { type: 'reorder', ids: ['a'], to: 'back' })), 'abc')
  assert.equal(order(run(doc, shape('d', 0))), 'bcad')
})

test('모양은 정한 것만 저장하고 null이면 테마로 돌아간다', () => {
  let doc = run(emptyDoc(), shape('a', 0, { fill: 'none' }), shape('b', 300), { type: 'connect', id: 'e', from: 'a', to: 'b' })
  doc = run(doc, { type: 'style', id: 'a', fill: 'blue', opacity: 40 }, { type: 'style', id: 'e', stroke: '#ff0000', line: 'dotted' })
  const svg = toSvg(buildScene(doc), () => undefined)
  for (const part of ['opacity="0.4"', '#ff0000']) assert.ok(svg.includes(part), part)
  doc = run(doc, { type: 'style', id: 'a', fill: null, opacity: null }, { type: 'style', id: 'e', stroke: null, line: null })
  assert.ok(!('fill' in doc.nodes['a']!) && !('opacity' in doc.nodes['a']!) && !('stroke' in doc.edges['e']!))
})

test('위험한 링크와 잘못된 색은 받지 않는다', () => {
  for (const bad of [{ link: 'javascript:alert(1)' }, { fill: 'url(#x)' }, { stroke: '"><script>' }, { opacity: 200 }]) {
    assert.ok(!commandSchema.safeParse({ type: 'style', id: 'a', ...bad }).success, JSON.stringify(bad))
  }
  assert.ok(commandSchema.safeParse({ type: 'style', id: 'a', link: 'https://example.com' }).success)
})
