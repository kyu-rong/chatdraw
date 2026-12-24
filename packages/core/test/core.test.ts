import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  NODE_H, NODE_W, Session, agentCommandSchema, applyPatches, buildScene, diff, emptyDoc, docSchema, execute, pickLang, routeEdges, textWidth, wrap,
  type Actor, type Command, type Doc,
} from '../src/index.ts'

const me: Actor = { kind: 'human', id: 'me', name: '나' }
const other: Actor = { kind: 'human', id: 'other', name: '동료' }
const ai: Actor = { kind: 'agent', id: 'claude', name: 'Claude' }

const shop: Command[] = [
  { type: 'add_node', id: 'web', label: 'Web', zone: 'client' },
  { type: 'add_node', id: 'api', label: 'API', zone: 'service' },
  { type: 'add_node', id: 'worker', label: 'Worker', zone: 'service' },
  { type: 'add_node', id: 'pg', label: 'PostgreSQL', zone: 'data' },
  { type: 'connect', from: 'web', to: 'api' },
  { type: 'connect', from: 'api', to: 'pg' },
  { type: 'connect', from: 'worker', to: 'pg' },
]
const web = () => new Session(emptyDoc({ template: 'web-service' }))
const noOverlap = (doc: Doc) => {
  const nodes = Object.values(doc.nodes)
  for (const a of nodes) for (const b of nodes) {
    if (a.id < b.id) assert.ok(Math.abs(a.x - b.x) >= NODE_W || Math.abs(a.y - b.y) >= NODE_H, `${a.id} overlaps ${b.id}`)
  }
}

test('영역 순서대로 겹치지 않게 배치한다', () => {
  const s = web()
  s.submit(ai, shop)
  const { web: w, api, worker, pg } = s.doc.nodes
  assert.ok(w!.x < api!.x && api!.x < pg!.x)
  assert.equal(api!.x, worker!.x)
  noOverlap(s.doc)
})

test('사람이 옮긴 노드는 AI가 요소를 추가해도 그대로 있다', () => {
  const s = web()
  s.submit(ai, shop)
  s.submit(me, [{ type: 'move_node', id: 'api', x: 333, y: -210 }])
  const before = s.doc.nodes
  s.submit(ai, [
    { type: 'add_node', id: 'redis', label: 'Redis', zone: 'data' },
    { type: 'add_node', id: 'cdn', label: 'CDN', zone: 'edge' },
    { type: 'connect', from: 'api', to: 'redis' },
  ])
  assert.equal(s.doc.nodes['api'], before['api'])
  assert.equal(s.doc.nodes['redis']!.x, s.doc.nodes['pg']!.x)
  noOverlap(s.doc)
})

test('AI는 사람이 고정한 노드를 명시적 요청 없이 옮길 수 없다', () => {
  const s = web()
  s.submit(ai, shop)
  s.submit(me, [{ type: 'move_node', id: 'api', x: 0, y: 500 }])
  const place = { type: 'place_beside', id: 'api', anchor: 'pg', side: 'right' } as const
  assert.throws(() => s.submit(ai, [place]), /positioned by the user/)
  s.submit(ai, [{ ...place, overridePinned: true }])
  assert.equal(s.doc.nodes['api']!.y, s.doc.nodes['pg']!.y)
})

test('같은 요청의 여러 변경은 한 번에 취소되고 다시 실행된다', () => {
  const s = web()
  s.submit(me, [{ type: 'set_meta', title: '주문' }])
  const start = s.doc
  s.submit(ai, shop.slice(0, 4), { request: '주문 시스템 그려줘' })
  s.submit(ai, shop.slice(4), { request: '주문 시스템 그려줘' })
  const drawn = s.doc
  assert.ok(s.undo(me))
  assert.deepEqual(s.doc, start)
  assert.ok(s.redo(me))
  assert.deepEqual(s.doc, drawn)
})

test('실행 취소는 다른 사람의 작업을 건드리지 않는다', () => {
  const s = web()
  s.submit(ai, shop)
  s.submit(me, [{ type: 'update_node', id: 'api', label: '내 이름' }])
  s.submit(other, [{ type: 'update_node', id: 'api', label: '동료 이름' }])
  s.undo(me)
  assert.equal(s.doc.nodes['api']!.label, '동료 이름')
  const stranger: Actor = { kind: 'human', id: 'x', name: 'x' }
  const s2 = web()
  s2.submit(me, [{ type: 'draw_node', id: 'a', label: 'A', x: 0, y: 0 }])
  assert.equal(s2.undo(stranger), false)
})

test('추가를 취소하면 그 노드에 연결된 남의 선도 정리한다', () => {
  const s = web()
  s.submit(me, [{ type: 'draw_node', id: 'a', label: 'A', x: 0, y: 0 }])
  s.submit(other, [{ type: 'draw_node', id: 'b', label: 'B', x: 400, y: 0 }, { type: 'connect', from: 'a', to: 'b' }])
  s.undo(me)
  assert.deepEqual(Object.keys(s.doc.nodes), ['b'])
  assert.deepEqual(s.doc.edges, {})
})

test('patch만 받은 클라이언트도 서버와 같은 문서를 갖는다', () => {
  const s = web()
  let replica = s.doc
  s.subscribe((c) => (replica = applyPatches(replica, JSON.parse(JSON.stringify(c.patches)))))
  s.submit(ai, shop)
  s.submit(me, [{ type: 'update_node', id: 'api', emphasis: true, icon: 'logos:redis' }])
  s.submit(me, [{ type: 'update_node', id: 'api', emphasis: false, icon: null }, { type: 'remove', id: 'web' }])
  s.undo(me)
  assert.deepEqual(replica, s.doc)
})

test('실패한 묶음은 아무것도 바꾸지 않고, 바뀌지 않은 노드는 같은 객체로 남는다', () => {
  const s = web()
  s.submit(ai, shop)
  const before = s.doc
  assert.throws(() => s.submit(ai, [{ type: 'update_node', id: 'api', label: 'X' }, { type: 'remove', id: '없음' }]), /changes\[1\]/)
  assert.equal(s.doc, before)
  s.submit(me, [{ type: 'update_node', id: 'api', label: 'X' }])
  assert.equal(s.doc.nodes['pg'], before.nodes['pg'])
  assert.equal(diff(before, s.doc).length, 1)
})

test('AI에게는 좌표를 직접 다루는 명령이 보이지 않는다', () => {
  assert.equal(agentCommandSchema.safeParse({ type: 'move_node', id: 'a', x: 1, y: 1 }).success, false)
  assert.throws(() => execute(emptyDoc(), [{ type: 'draw_node', id: 'a', label: 'A', x: 1, y: 1 }], ai), /not available/)
})

test('워크플로우는 레인으로 나뉘고 과정이 왼쪽에서 오른쪽으로 흐른다', () => {
  const doc = execute(emptyDoc({ template: 'workflow' }), [
    { type: 'add_node', id: 'buyer', label: '구매자', zone: 'actor' },
    { type: 'add_node', id: 'order', label: '주문', zone: 'process' },
    { type: 'add_node', id: 'pay', label: '결제', zone: 'process' },
    { type: 'add_node', id: 'receipt', label: '영수증', zone: 'output' },
    { type: 'connect', from: 'buyer', to: 'order' },
    { type: 'connect', from: 'order', to: 'pay' },
    { type: 'connect', from: 'pay', to: 'receipt' },
  ], ai)
  const n = doc.nodes
  assert.ok(n['buyer']!.y < n['order']!.y && n['order']!.y < n['receipt']!.y)
  assert.equal(n['order']!.y, n['pay']!.y)
  assert.ok(n['order']!.x < n['pay']!.x)
  assert.equal(n['pay']!.x, n['receipt']!.x)
})

test('테마를 바꿔도 노드 위치는 같다', () => {
  const s = web()
  s.submit(ai, shop)
  const at = () => buildScene(s.doc).shapes.filter((x) => x.kind === 'node').map((x) => [x.id, x.x, x.y])
  const clean = at()
  s.submit(me, [{ type: 'set_meta', theme: 'sketch' }])
  assert.deepEqual(at(), clean)
})

test('연결선은 관계없는 노드를 통과하지 않는다', () => {
  const doc = execute(emptyDoc(), [
    { type: 'draw_node', id: 'a', label: 'A', x: 0, y: 0 },
    { type: 'draw_node', id: 'mid', label: 'M', x: 300, y: 0 },
    { type: 'draw_node', id: 'b', label: 'B', x: 600, y: 0 },
    { type: 'connect', from: 'a', to: 'b' },
  ], me)
  const points = routeEdges(doc).get('a-b')!
  points.slice(1).forEach(([x, y], i) => {
    const [px, py] = points[i]!
    const hit = Math.min(x, px) < 300 + NODE_W && Math.max(x, px) > 300 && Math.min(y, py) < NODE_H && Math.max(y, py) > 0
    assert.equal(hit, false)
  })
})

test('긴 이름은 정해진 폭과 줄 수 안에 들어간다', () => {
  for (const text of ['아주아주긴한글이름을가진결제처리서비스입니다정말로', 'authentication authorization gateway service', 'A'.repeat(80)]) {
    const lines = wrap(text, 14, 120, 3)
    assert.ok(lines.length <= 3)
    for (const l of lines) assert.ok(textWidth(l, 14) <= 120, l)
  }
})

test('한 단어는 줄 수 있는 만큼 줄여서 끊기지 않게 한다', () => {
  for (const theme of ['clean', 'sketch']) {
    const doc = execute(emptyDoc({ theme }), [{ type: 'draw_node', id: 'a', label: 'PostgreSQL', x: 0, y: 0 }, { type: 'update_node', id: 'a', icon: 'logos:postgresql' }], me)
    const texts = buildScene(doc).shapes[0]!.prims.filter((p) => p.kind === 'text').map((p) => p.text)
    assert.deepEqual(texts, ['PostgreSQL'], theme)
  }
})

test('영역 제목은 보는 사람이 아니라 그림의 언어를 따른다', () => {
  const s = web()
  s.submit(ai, shop)
  const titles = () => buildScene(s.doc).shapes.filter((x) => x.kind === 'zone').flatMap((x) => x.prims.flatMap((p) => (p.kind === 'text' ? [p.text] : [])))
  assert.deepEqual(titles(), ['Client', 'Services', 'Data'])
  s.submit(ai, [{ type: 'set_meta', lang: 'ko' }])
  assert.deepEqual(titles(), ['클라이언트', '서비스', '데이터'])
})

test('지원하지 않는 언어는 다음 선호 언어로, 없으면 영어로 정한다', () => {
  assert.equal(pickLang(['fr-FR', 'ko-KR', 'en']), 'ko')
  assert.equal(pickLang(['fr', 'xx']), 'en')
  const { lang: _, ...meta } = emptyDoc().meta
  assert.equal(docSchema.parse({ ...emptyDoc(), meta }).meta.lang, 'en')
})

test('여러 언어의 긴 이름도 넘치지 않고, 이모지를 자르지 않는다', () => {
  for (const text of ['ユーザー認証と決済処理を担当するサービス', '用户认证和支付处理服务', 'Zahlungsabwicklungsdienst', 'خدمة معالجة المدفوعات', '👩‍👩‍👧‍👦'.repeat(12)]) {
    const lines = wrap(text, 14, 100, 3)
    for (const line of lines) assert.ok(textWidth(line, 14) <= 100, line)
    assert.ok(!/^\u200d|\u200d…?$/.test(lines.join('\n')))
  }
})
