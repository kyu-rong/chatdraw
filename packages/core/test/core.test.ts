import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  Grid,
  NODE_H,
  NODE_W,
  Session,
  agentCommandSchema,
  applyPatches,
  buildScene,
  diff,
  emptyDoc,
  docSchema,
  execute,
  flaws,
  foldingOf,
  groupBoxes,
  insideNode,
  titleOf,
  standIn,
  unfoldedMoves,
  visible,
  boxOf,
  areaOf,
  templates,
  pickLang,
  routeEdges,
  sampleDoc,
  sizeOf,
  tangle,
  textWidth,
  wrap,
  type Actor,
  type Command,
  type Doc,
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
  for (const a of nodes)
    for (const b of nodes) {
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
  s.submit(other, [
    { type: 'draw_node', id: 'b', label: 'B', x: 400, y: 0 },
    { type: 'connect', from: 'a', to: 'b' },
  ])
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
  s.submit(me, [
    { type: 'update_node', id: 'api', emphasis: false, icon: null },
    { type: 'remove', id: 'web' },
  ])
  s.undo(me)
  assert.deepEqual(replica, s.doc)
})

test('실패한 묶음은 아무것도 바꾸지 않고, 바뀌지 않은 노드는 같은 객체로 남는다', () => {
  const s = web()
  s.submit(ai, shop)
  const before = s.doc
  assert.throws(
    () =>
      s.submit(ai, [
        { type: 'update_node', id: 'api', label: 'X' },
        { type: 'remove', id: '없음' },
      ]),
    /changes\[1\]/,
  )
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
  const doc = execute(
    emptyDoc({ template: 'workflow' }),
    [
      { type: 'add_node', id: 'buyer', label: '구매자', zone: 'actor' },
      { type: 'add_node', id: 'order', label: '주문', zone: 'process' },
      { type: 'add_node', id: 'pay', label: '결제', zone: 'process' },
      { type: 'add_node', id: 'receipt', label: '영수증', zone: 'output' },
      { type: 'connect', from: 'buyer', to: 'order' },
      { type: 'connect', from: 'order', to: 'pay' },
      { type: 'connect', from: 'pay', to: 'receipt' },
    ],
    ai,
  )
  const n = doc.nodes
  assert.ok(n['buyer']!.y < n['order']!.y && n['order']!.y < n['receipt']!.y)
  assert.equal(n['order']!.y, n['pay']!.y)
  assert.ok(n['order']!.x < n['pay']!.x)
  assert.equal(n['pay']!.x, n['receipt']!.x)
})

test('테마를 바꿔도 노드 위치는 같다', () => {
  const s = web()
  s.submit(ai, shop)
  const at = () =>
    buildScene(s.doc)
      .shapes.filter((x) => x.kind === 'node')
      .map((x) => [x.id, x.x, x.y])
  const clean = at()
  s.submit(me, [{ type: 'set_meta', theme: 'sketch' }])
  assert.deepEqual(at(), clean)
})

test('연결선은 관계없는 노드를 통과하지 않는다', () => {
  const doc = execute(
    emptyDoc(),
    [
      { type: 'draw_node', id: 'a', label: 'A', x: 0, y: 0 },
      { type: 'draw_node', id: 'mid', label: 'M', x: 300, y: 0 },
      { type: 'draw_node', id: 'b', label: 'B', x: 600, y: 0 },
      { type: 'connect', from: 'a', to: 'b' },
    ],
    me,
  )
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
    const doc = execute(
      emptyDoc({ theme }),
      [
        { type: 'draw_node', id: 'a', label: 'PostgreSQL', x: 0, y: 0 },
        { type: 'update_node', id: 'a', icon: 'logos:postgresql' },
      ],
      me,
    )
    const texts = buildScene(doc)
      .shapes[0]!.prims.filter((p) => p.kind === 'text')
      .map((p) => p.text)
    assert.deepEqual(texts, ['PostgreSQL'], theme)
  }
})

test('영역 제목은 보는 사람이 아니라 그림의 언어를 따른다', () => {
  const s = web()
  s.submit(ai, shop)
  const titles = () =>
    buildScene(s.doc)
      .shapes.filter((x) => x.kind === 'zone')
      .flatMap((x) => x.prims.flatMap((p) => (p.kind === 'text' ? [p.text] : [])))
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

const cloud: Command[] = [
  { type: 'add_group', id: 'aws', label: 'AWS' },
  { type: 'add_group', id: 'vpc', label: 'VPC', parent: 'aws' },
  { type: 'add_node', id: 'user', label: 'User' },
  { type: 'add_node', id: 'lb', label: 'ALB', group: 'aws' },
  { type: 'add_node', id: 'app', label: 'ECS', note: 'API server', group: 'vpc' },
  { type: 'add_node', id: 'job', label: 'Batch', group: 'vpc' },
  { type: 'add_node', id: 'db', label: 'RDS', group: 'vpc' },
  { type: 'connect', from: 'user', to: 'lb', label: 'HTTPS' },
  { type: 'connect', from: 'lb', to: 'app' },
  { type: 'connect', from: 'app', to: 'db' },
  { type: 'connect', from: 'job', to: 'db' },
  { type: 'connect', from: 'db', to: 'app', label: 'back' },
]
/** 그룹은 자기 노드를 모두 감싸고, 남의 노드는 하나도 감싸지 않는다. */
const groupsFit = (doc: Doc) => {
  for (const [id, box] of groupBoxes(doc))
    for (const n of Object.values(doc.nodes)) {
      let inside = false
      for (let g = n.group; g; g = doc.groups[g]!.parent) inside ||= g === id
      const within = n.x >= box.x && n.x + NODE_W <= box.x + box.w && n.y >= box.y && n.y + NODE_H <= box.y + box.h
      const clear = n.x >= box.x + box.w || n.x + NODE_W <= box.x || n.y >= box.y + box.h || n.y + NODE_H <= box.y
      assert.ok(inside ? within : clear, `${n.id} vs ${id}`)
    }
}

test('중첩 그룹은 흐름대로 놓이고, 남의 노드를 감싸지 않는다', () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(ai, cloud)
  const n = s.doc.nodes
  const along = (axis: 'x' | 'y') => n['user']![axis] < n['lb']![axis] && n['lb']![axis] < n['app']![axis] && n['app']![axis] < n['db']![axis]
  assert.ok(along('x') || along('y'))
  noOverlap(s.doc)
  groupsFit(s.doc)
  // 나눠서 그려도 한 번에 그린 것과 같다.
  const parts = new Session(emptyDoc({ template: 'cloud' }))
  for (const c of cloud) parts.submit(ai, [c])
  assert.deepEqual(parts.doc, s.doc)
})

test('사람이 손댄 뒤에는 그룹이 있어도 새 노드의 자리만 찾는다', () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(ai, cloud)
  s.submit(me, [{ type: 'move_node', id: 'user', x: s.doc.nodes['user']!.x, y: s.doc.nodes['user']!.y - 90 }])
  const before = s.doc.nodes
  s.submit(ai, [
    { type: 'add_node', id: 'cache', label: 'Redis', group: 'vpc' },
    { type: 'add_node', id: 'pay', label: 'Stripe' },
    { type: 'connect', from: 'app', to: 'cache' },
    { type: 'connect', from: 'app', to: 'pay' },
  ])
  for (const id of Object.keys(before)) assert.equal(s.doc.nodes[id], before[id])
  noOverlap(s.doc)
  groupsFit(s.doc)
})

test('그룹을 지우면 안의 노드는 바깥 그룹에 남고, 취소하면 돌아온다', () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(ai, cloud)
  const drawn = s.doc
  s.submit(me, [{ type: 'remove', id: 'vpc' }])
  assert.equal(s.doc.nodes['db']!.group, 'aws')
  s.undo(me)
  assert.deepEqual(s.doc, drawn)
  assert.deepEqual(docSchema.parse(JSON.parse(JSON.stringify(drawn))), drawn)
  assert.throws(() => s.submit(ai, [{ type: 'add_node', id: 'x', label: 'X', group: 'nope' }]), /Existing: aws, vpc/)
  assert.throws(() => web().submit(ai, [{ type: 'add_group', id: 'g', label: 'G' }]), /zones/)
})

test('사람이 고른 구조를 AI가 바꾸지 못한다', () => {
  const s = new Session(emptyDoc())
  s.submit(me, [{ type: 'set_template', template: 'cloud' }])
  assert.throws(() => s.submit(ai, [{ type: 'set_template', template: 'workflow' }]), /user chose/)
  s.submit(me, [{ type: 'set_template', template: 'workflow' }])
  assert.equal(s.doc.meta.template, 'workflow')
})

test('레인에서 갈라지는 결과물은 옆으로 늘리지 않고 세로로 쌓는다', () => {
  const doc = execute(
    emptyDoc({ template: 'workflow' }),
    [
      { type: 'add_node', id: 'build', label: 'Build', zone: 'process' },
      ...['a', 'b', 'c'].flatMap((id): Command[] => [
        { type: 'add_node', id, label: id, zone: 'output' },
        { type: 'connect', from: 'build', to: id },
      ]),
    ],
    ai,
  )
  assert.equal(new Set(['a', 'b', 'c'].map((id) => doc.nodes[id]!.x)).size, 1)
  noOverlap(doc)
})

test('레인 안의 순서는 선이 서로 가로지르지 않게 정한다', () => {
  const doc = execute(
    emptyDoc({ template: 'workflow' }),
    [
      ...['a', 'b'].map((id): Command => ({ type: 'add_node', id, label: id, zone: 'process' })),
      ...['x', 'y'].map((id): Command => ({ type: 'add_node', id, label: id, zone: 'output' })),
      ...[
        ['a', 'y'],
        ['b', 'x'],
      ].map(([from, to]): Command => ({ type: 'connect', from: from!, to: to! })),
      { type: 'add_node', id: 'z', label: 'z', zone: 'process' },
      { type: 'connect', from: 'a', to: 'z' },
      { type: 'connect', from: 'b', to: 'z' },
    ],
    ai,
  )
  assert.ok(tangle(doc) < tangle({ ...doc, nodes: { ...doc.nodes, x: { ...doc.nodes['y']!, id: 'x' }, y: { ...doc.nodes['x']!, id: 'y' } } }))
})

test('연결선 이름은 노드도 자기 선도 가리지 않는다', () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(
    ai,
    cloud.map((c) => (c.type === 'connect' ? { ...c, label: '요청 전달' } : c)),
  )
  const routes = routeEdges(s.doc)
  for (const shape of buildScene(s.doc).shapes.filter((x) => x.kind === 'edge')) {
    const back = shape.prims.find((p) => p.kind === 'path' && p.fill && !p.stroke) as { d: string }
    const [x, y, w, h] = back.d.match(/-?[\d.]+/g)!.map(Number) as [number, number, number, number]
    for (const n of Object.values(s.doc.nodes)) assert.ok(x >= n.x + NODE_W || x + w <= n.x || y >= n.y + NODE_H || y + h <= n.y, `${shape.id} covers ${n.id}`)
    routes
      .get(shape.id)!
      .slice(1)
      .forEach(([bx, by], i, rest) => {
        const [ax, ay] = i ? rest[i - 1]! : routes.get(shape.id)![0]!
        assert.ok(Math.max(ax, bx) <= x || Math.min(ax, bx) >= x + w || Math.max(ay, by) <= y || Math.min(ay, by) >= y + h, `${shape.id} covers itself`)
      })
  }
})

test('모든 구조의 미리보기 예시가 실제로 그려진다', () => {
  for (const t of Object.values(templates)) {
    const doc = sampleDoc(t.id)
    const circles = t.flow === 'sets' ? t.sample.groups!.length : 0
    assert.equal(Object.keys(doc.nodes).length, t.sample.nodes.length + circles)
    if (!circles) noOverlap(doc)
  }
})

test('단계가 많으면 화면에 크게 보이는 방향으로 흐른다', () => {
  const chain = (n: number) =>
    execute(
      emptyDoc({ template: 'cloud' }),
      Array.from({ length: n }, (_, i): Command[] => [{ type: 'add_node', id: `n${i}`, label: 'N' }, ...(i ? [{ type: 'connect', from: `n${i - 1}`, to: `n${i}` } as Command] : [])]).flat(),
      ai,
    ).nodes
  assert.ok(chain(3)['n2']!.x > chain(3)['n0']!.x)
  assert.equal(chain(7)['n6']!.x, chain(7)['n0']!.x)
})

test('같은 줄에 있는 노드를 건너뛸 때는 옆으로 돌아간다', () => {
  const at = (id: string, y: number): Command => ({ type: 'draw_node', id, label: id, x: 0, y })
  const doc = execute(emptyDoc(), [at('a', 0), at('b', 200), at('c', 400), { type: 'connect', from: 'a', to: 'c' }], me)
  const points = routeEdges(doc).get('a-c')!
  assert.ok(points.some(([x]) => x < 0 || x > NODE_W))
})

test('공간 인덱스는 전체를 훑은 것과 같은 것을 한 번씩 찾는다', () => {
  let seed = 5
  const random = (max: number) => ((seed = (seed * 48271) % 2147483647) % (max * 2)) - max
  const boxes = Array.from({ length: 300 }, (_, i) => {
    const [x, y] = [random(3000), random(3000)]
    return [x, y, x + Math.abs(random(900)), y + Math.abs(random(400)), i] as const
  })
  const grid = new Grid<number>()
  for (const [x0, y0, x1, y1, i] of boxes) grid.add(x0, y0, x1, y1, i)
  for (const [x0, y0, x1, y1] of boxes) {
    const found: number[] = []
    grid.near(x0, y0, x1, y1, (i) => void found.push(i))
    assert.deepEqual(
      found.sort((a, b) => a - b),
      boxes.filter((b) => b[0] <= x1 && b[2] >= x0 && b[1] <= y1 && b[3] >= y0).map((b) => b[4]),
    )
  }
})

test('조금씩 그려도 한 번에 그린 것과 같고, 그 사이 사람이 고친 것은 남는다', () => {
  const ai: Actor = { kind: 'agent', id: 'ai', name: 'AI' }
  const me: Actor = { kind: 'human', id: 'me', name: '' }
  for (const [template, { sample, zones, flow }] of Object.entries(templates)) {
    const start = emptyDoc({ template })
    const at = (where?: string) => (!where ? {} : zones.length ? { zone: where } : { group: where })
    const changes: Command[] = [
      ...(sample.groups ?? []).map(([id, parent]): Command => ({ type: flow === 'sets' ? 'add_set' : 'add_group', id, label: id, ...(parent && { parent }) })),
      ...sample.nodes.map(([id, where, shape]): Command => ({ type: 'add_node', id, label: id, ...at(where), ...(shape && { shape }) })),
      ...(flow === 'sets' ? [['a'], ['a', 'b'], ['a', 'b', 'c']].map((sets, i): Command => ({ type: 'add_node', id: `i${i}`, label: `항목 ${i}`, in: sets })) : []),
      ...sample.links.map(([from, to]): Command => ({ type: 'connect', from, to })),
    ]
    const live = new Session(start)
    const draft = live.draft(ai, 'r')
    changes.forEach((_, i) => assert.ok(draft.update(changes.slice(0, i + 1))))
    assert.deepEqual(live.doc, execute(start, changes, ai), template)

    const first = sample.nodes[0]?.[0] ?? 'a'
    live.submit(me, [{ type: 'move_node', id: first, x: 5000, y: 5000 }])
    draft.update(changes)
    assert.equal(live.doc.nodes[first]!.x, 5000)
    live.submit(me, [{ type: 'remove', id: first }])
    draft.update(changes)
    assert.ok(!live.doc.nodes[first] && Object.values(live.doc.edges).every((e) => e.from !== first && e.to !== first))
    draft.discard()
    assert.deepEqual(live.doc, start)
  }
})

test('붙어 있는 두 노드 사이에 끼우면 화살표가 거꾸로 가지 않고, 사람이 옮긴 노드는 그대로 있다', () => {
  for (const pinNext of [false, true]) {
    const s = new Session(emptyDoc({ template: 'cloud' }))
    s.submit(ai, [
      { type: 'add_group', id: 'aws', label: 'AWS' },
      { type: 'add_node', id: 'user', label: 'User' },
      ...['app', 'pay', 'db', 'mail'].map((id): Command => ({ type: 'add_node', id, label: id, group: 'aws' })),
      ...[
        ['user', 'app'],
        ['app', 'pay'],
        ['app', 'db'],
        ['pay', 'mail'],
      ].map(([from, to]): Command => ({ type: 'connect', from: from!, to: to! })),
    ])
    const id = pinNext ? 'db' : 'mail'
    s.submit(me, [{ type: 'move_node', id, x: s.doc.nodes[id]!.x + 20, y: s.doc.nodes[id]!.y + 60 }])
    const before = s.doc.nodes
    s.submit(ai, [
      { type: 'add_node', id: 'redis', label: 'Redis', group: 'aws' },
      { type: 'connect', from: 'app', to: 'redis' },
      { type: 'connect', from: 'redis', to: 'db' },
      { type: 'remove', id: 'app-db' },
    ])
    const { app, redis, db } = s.doc.nodes
    for (const same of ['user', 'app', 'pay', id]) assert.deepEqual(s.doc.nodes[same], before[same])
    if (!pinNext) assert.ok(app!.x + NODE_W <= redis!.x && redis!.x + NODE_W <= db!.x, '앱 → Redis → DB 순서')
    noOverlap(s.doc)
  }
})

const textsOf = (doc: Doc, id: string) =>
  buildScene(doc)
    .shapes.find((s) => s.id === id)!
    .prims.flatMap((p) => (p.kind === 'text' ? [p.text] : []))

test('한두 글자가 넘치면 상자를 넓혀 한 줄로 쓰고, 많이 넘치면 줄 길이를 고르게 나눈다', () => {
  for (const theme of ['clean', 'sketch']) {
    const s = new Session(emptyDoc({ template: 'cloud', theme }))
    s.submit(ai, [
      { type: 'add_node', id: 'a', label: '입사 등록', note: '1일차 · 서류 제출·확인', icon: 'lucide:user' },
      { type: 'add_node', id: 'b', label: 'API' },
      { type: 'add_node', id: 'c', label: '검증', note: '이메일 비밀번호 검증 그리고 접속 기록과 이상 접속 탐지 결과 저장', icon: 'lucide:user' },
      { type: 'connect', from: 'a', to: 'b' },
      { type: 'connect', from: 'b', to: 'c' },
    ])
    assert.deepEqual(textsOf(s.doc, 'a'), ['입사 등록', '1일차 · 서류 제출·확인'])
    assert.equal(sizeOf(s.doc.nodes['b']!).w, NODE_W)
    const [, first, last] = textsOf(s.doc, 'c')
    assert.ok(textWidth(last!, 1) > textWidth(first!, 1) * 0.5, `${first} / ${last}`)
    noOverlap(s.doc)
    // 글자를 줄이면 폭도 돌아온다.
    s.submit(ai, [{ type: 'update_node', id: 'a', note: null }])
    assert.equal(s.doc.nodes['a']!.w, undefined)
  }
})

test('사람이 옮긴 상자는 글자가 바뀌어도 폭과 자리가 그대로이고, 나머지는 제자리에서 양옆으로 넓어진다', () => {
  const s = web()
  s.submit(ai, shop)
  s.submit(me, [{ type: 'move_node', id: 'api', x: 272, y: -300 }])
  const before = s.doc.nodes
  const note = '주문 접수와 결제 요청 처리'
  s.submit(ai, [
    { type: 'update_node', id: 'api', note },
    { type: 'update_node', id: 'pg', note, icon: 'logos:postgresql' },
  ])
  const box = (n: Doc['nodes'][string]) => [n.x, n.y, sizeOf(n).w]
  assert.deepEqual(box(s.doc.nodes['api']!), box(before['api']!))
  const [was, now] = [before['pg']!, s.doc.nodes['pg']!]
  assert.ok(sizeOf(now).w > NODE_W)
  assert.equal(now.x + sizeOf(now).w / 2, was.x + NODE_W / 2)
  noOverlap(s.doc)
})

test('다 그린 뒤 화살표가 테두리에 묻히거나 이름이 상자에 가려지지 않게 간격을 고친다', () => {
  const s = new Session(emptyDoc({ template: 'cloud' }))
  s.submit(ai, [
    { type: 'add_group', id: 'aws', label: 'AWS' },
    ...['api', 'queue', 'worker', 'db'].map((id): Command => ({ type: 'add_node', id, label: id, group: 'aws' })),
    { type: 'add_node', id: 'pg', label: '결제사' },
    ...[
      ['api', 'queue'],
      ['queue', 'worker'],
      ['worker', 'db'],
      ['worker', 'pg'],
    ].map(([from, to]): Command => ({ type: 'connect', from: from!, to: to!, label: '결제 요청' })),
  ])
  assert.equal(flaws(s.doc), 0)

  const flow = new Session(emptyDoc({ template: 'workflow' }))
  flow.submit(ai, [
    ...['actor', 'process', 'output'].flatMap((zone) => [0, 1, 2, 3].map((i): Command => ({ type: 'add_node', id: `${zone}${i}`, label: `${zone} ${i}`, zone }))),
    ...[0, 1, 2, 3].flatMap((i): Command[] => [
      { type: 'connect', from: `actor${i}`, to: `process${i}`, label: '장비 지급과 설정 지원' },
      { type: 'connect', from: `process${i}`, to: `output${i}`, label: '확인 완료' },
    ]),
    ...[0, 1, 2].map((i): Command => ({ type: 'connect', from: `process${i}`, to: `process${i + 1}` })),
  ])
  assert.equal(flaws(flow.doc), 0)
  noOverlap(flow.doc)
})

test('노드를 모두 지워도 배치가 실패하지 않는다', () => {
  const s = new Session(emptyDoc({ template: 'workflow' }))
  s.submit(ai, [{ type: 'add_node', id: 'a', label: 'A', zone: 'actor' }])
  s.submit(ai, [{ type: 'remove', id: 'a' }])
  assert.deepEqual(s.doc.nodes, {})
})

test('플로우 차트는 아래로 흐르고, 되돌아가는 화살표가 다른 도형을 지나지 않는다', () => {
  const node = (id: string, shape?: 'pill' | 'diamond'): Command => ({ type: 'add_node', id, label: '정보가 맞는가?', ...(shape && { shape }) })
  const link = (from: string, to: string, label?: string): Command => ({ type: 'connect', from, to, ...(label && { label }) })
  const changes = [
    node('s', 'pill'),
    node('in'),
    node('ok', 'diamond'),
    node('home'),
    node('many', 'diamond'),
    node('lock'),
    node('forgot', 'diamond'),
    node('mail'),
    node('e', 'pill'),
    node('e2', 'pill'),
    link('s', 'in'),
    link('in', 'ok'),
    link('ok', 'home', '예'),
    link('ok', 'many', '아니요'),
    link('many', 'lock', '예'),
    link('many', 'forgot', '아니요'),
    link('forgot', 'mail', '예'),
    link('forgot', 'in', '아니요'),
    link('home', 'e'),
    link('lock', 'e2'),
    link('mail', 'e2'),
  ]
  const s = new Session(emptyDoc({ template: 'flowchart' }))
  s.submit(ai, changes)
  assert.ok(s.doc.nodes['s']!.y < s.doc.nodes['in']!.y && s.doc.nodes['in']!.y < s.doc.nodes['ok']!.y)
  assert.equal(flaws(s.doc), 0)
  docSchema.parse(s.doc)
  // 사람이 손댄 뒤에 넣은 마름모도 겹치지 않는다.
  s.submit(me, [{ type: 'move_node', id: 'e', x: 900, y: 900 }])
  s.submit(ai, [node('more', 'diamond'), link('home', 'more')])
  const more = boxOf(s.doc.nodes['more']!)
  for (const n of Object.values(s.doc.nodes)) {
    const b = boxOf(n)
    assert.ok(n.id === 'more' || more.x >= b.x + b.w || b.x >= more.x + more.w || more.y >= b.y + b.h || b.y >= more.y + more.h, n.id)
  }
  assert.throws(() => execute(emptyDoc({ template: 'cloud' }), [node('x', 'diamond')], ai), /flowchart/)
})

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

const joinSets: Command[] = [
  { type: 'add_set', id: 'a', label: '고객' },
  { type: 'add_set', id: 'b', label: '주문' },
  { type: 'add_node', id: 'both', label: '둘 다', in: ['a', 'b'] },
]
const choose: Command[] = [
  { type: 'add_section', id: 'flow', label: '고르는 법', template: 'flowchart' },
  { type: 'add_node', id: 'q', label: '짝이 필요한가?', group: 'flow', shape: 'diamond' },
  { type: 'add_node', id: 'l', label: 'LEFT', group: 'flow' },
  { type: 'add_node', id: 'i', label: 'INNER', group: 'flow' },
  { type: 'connect', from: 'q', to: 'l', label: '예' },
  { type: 'connect', from: 'q', to: 'i', label: '아니요' },
]
const pay = (group?: string): Command[] => [
  ...['user', 'shop', 'card'].map((id): Command => ({ type: 'add_node', id, label: id, ...(group && { group }) })),
  { type: 'connect', from: 'user', to: 'shop', label: '결제' },
  { type: 'connect', from: 'shop', to: 'card', label: '승인 요청' },
  { type: 'connect', from: 'card', to: 'shop', label: '승인', dashed: true },
  { type: 'connect', from: 'shop', to: 'shop', label: '저장' },
  { type: 'connect', from: 'shop', to: 'user', label: '완료', dashed: true },
]

test('한 장에 서로 다른 구조를 붙여도 섞이거나 겹치지 않는다', () => {
  const s = new Session(emptyDoc({ template: 'venn' }))
  s.submit(ai, joinSets)
  const first = s.doc.nodes
  const all: Command[] = [
    ...choose,
    { type: 'add_section', id: 'pay', label: '결제', template: 'sequence' },
    ...pay('pay'),
    { type: 'add_section', id: 'arch', label: '구조', template: 'web-service' },
    { type: 'add_node', id: 'web', label: 'Web', zone: 'client', group: 'arch' },
    { type: 'add_node', id: 'db', label: 'DB', zone: 'data', group: 'arch' },
    { type: 'connect', from: 'web', to: 'db' },
    { type: 'connect', from: 'l', to: 'web' },
  ]
  // 조금씩 그려도 한 번에 그린 것과 같다.
  let drafted = s.doc
  for (let i = 1; i <= all.length; i++) drafted = execute(s.doc, all.slice(0, i), ai)
  s.submit(ai, all)
  assert.deepEqual(drafted, s.doc)
  docSchema.parse(s.doc)
  for (const n of Object.values(first)) assert.equal(s.doc.nodes[n.id], n)
  const { flow, pay: seq, arch } = Object.fromEntries(groupBoxes(s.doc))
  const sets = boxOf({ ...s.doc.nodes['a']! })
  const boxes = [sets, boxOf(s.doc.nodes['b']!), flow!, seq!, arch!]
  boxes.forEach((a, i) => boxes.slice(Math.max(2, i + 1)).forEach((b) => assert.ok(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h)))
  assert.deepEqual(
    buildScene(s.doc)
      .shapes.filter((x) => x.kind === 'zone')
      .map((x) => x.id),
    ['zone:arch--client', 'zone:arch--data'],
  )
  assert.throws(() => execute(s.doc, [{ type: 'add_node', id: 'z', label: 'z', group: 'arch' }], ai), /zone/)

  // 사람이 손댄 구역은 다른 구역이 커져도 그대로 있다.
  s.submit(me, [{ type: 'move_node', id: 'q', x: s.doc.nodes['q']!.x + 10, y: s.doc.nodes['q']!.y }])
  const held = ['q', 'l', 'i'].map((id) => s.doc.nodes[id])
  s.submit(ai, [
    { type: 'add_node', id: 'api', label: 'API', zone: 'service', group: 'arch' },
    { type: 'connect', from: 'web', to: 'api' },
  ])
  held.forEach((n) => assert.equal(s.doc.nodes[n!.id], n))

  s.submit(ai, [{ type: 'remove', id: 'pay' }])
  assert.ok(!s.doc.nodes['user'] && s.doc.nodes['web'] && s.doc.nodes['q'])
  s.undo(ai)
  assert.ok(s.doc.nodes['user'])
  // 사람은 묶음만 푼다. 영역이 없는 곳으로 나온 것은 그 자리에 남는다.
  const at = s.doc.nodes['web']!
  s.submit(me, [{ type: 'remove', id: 'arch' }])
  assert.deepEqual([s.doc.nodes['web']!.x, s.doc.nodes['web']!.y, s.doc.nodes['web']!.zone], [at.x, at.y, undefined])
})

test('시퀀스의 메시지는 일어난 순서대로 놓이고 순서를 바꿀 수 있다', () => {
  const s = new Session(emptyDoc({ template: 'sequence' }))
  s.submit(ai, pay())
  const order = () => [...routeEdges(s.doc)].sort((a, b) => a[1][0]![1] - b[1][0]![1]).map(([id]) => id)
  assert.deepEqual(order(), ['user-shop', 'shop-card', 'card-shop', 'shop-shop', 'shop-user'])
  assert.ok(s.doc.nodes['user']!.x < s.doc.nodes['shop']!.x && s.doc.nodes['shop']!.x < s.doc.nodes['card']!.x)
  s.submit(ai, [{ type: 'connect', from: 'user', to: 'shop', label: '취소', after: null }])
  assert.equal(order()[0], 'user-shop-2')
  s.submit(me, [{ type: 'update_edge', id: 'user-shop-2', after: 'card-shop' }])
  assert.deepEqual(order().slice(2, 5), ['card-shop', 'user-shop-2', 'shop-shop'])
  assert.throws(() => execute(s.doc, [{ type: 'connect', from: 'user', to: 'shop', after: 'nope' }], ai), /does not exist/)
  const plain = new Session(emptyDoc({ template: 'web-service' }))
  plain.submit(ai, shop)
  assert.throws(() => execute(plain.doc, [{ type: 'connect', from: 'web', to: 'web' }], ai), /sequence/)
})

test('사람이 구역을 복사하면 그린 자리와 메시지 순서가 그대로 남는다', () => {
  const s = new Session(emptyDoc({ template: 'web-service' }))
  s.submit(me, [
    { type: 'add_section', id: 'copy', label: '사본', template: 'sequence' },
    { type: 'draw_node', id: 'a', label: 'A', x: 0, y: 500, group: 'copy' },
    { type: 'connect', id: 'self', from: 'a', to: 'a', label: '저장' },
  ])
  assert.equal(s.doc.edges['self']!.step, 0)
  assert.equal(s.doc.nodes['a']!.y, 500)
})

test('접은 그룹은 작은 카드가 되어도 순서를 지키고, 펴면 처음과 똑같다', () => {
  const s = new Session(emptyDoc({ template: 'free' }))
  s.submit(ai, [
    ...['front', 'back'].flatMap((g): Command[] => [
      { type: 'add_group', id: g, label: g },
      { type: 'add_group', id: `${g}in`, label: `${g}in`, parent: g },
      ...[1, 2, 3].map((i): Command => ({ type: 'add_node', id: `${g}${i}`, label: `${g}${i}`, group: i === 3 ? `${g}in` : g })),
    ]),
    { type: 'add_node', id: 'user', label: 'User' },
    { type: 'connect', id: 'e0', from: 'user', to: 'front1', label: 'open' },
    { type: 'connect', id: 'e1', from: 'front1', to: 'back1' },
    { type: 'connect', id: 'e2', from: 'front3', to: 'back3' },
    { type: 'connect', id: 'e3', from: 'back2', to: 'front2' },
    { type: 'connect', id: 'e4', from: 'front1', to: 'front3' },
  ])
  const open = s.doc
  const scene = JSON.stringify(buildScene(open))
  const fold = (id: string, folded: boolean) => s.submit(me, [{ type: 'update_group', id, folded }])
  fold('back', true)
  assert.deepEqual(s.doc.nodes, open.nodes)
  let view = visible(s.doc)
  const was = groupBoxes(open)
  assert.ok(view.nodes['back']!.w! < was.get('back')!.w)
  const [ids, at] = [['user', 'front', 'back'], (doc: Doc, id: string) => groupBoxes(doc).get(id) ?? boxOf(doc.nodes[id]!)]
  const order = (doc: Doc, axis: 'x' | 'y') => ids.flatMap((a) => ids.map((b) => Math.sign(at(doc, a)[axis] - at(doc, b)[axis]))).join()
  for (const axis of ['x', 'y'] as const) assert.equal(order(view, axis), order(open, axis))
  assert.equal(standIn(s.doc, 'back3'), 'back')
  assert.equal(standIn(s.doc, 'front3'), 'front3')
  fold('front', true)
  view = visible(s.doc)
  assert.deepEqual(Object.keys(view.nodes).sort(), ['back', 'front', 'user'])
  // 하나뿐인 선은 이름과 id가 그대로이고, 여러 개는 양쪽 화살표가 있는 굵은 선 하나가 된다.
  assert.equal(view.edges['e0']!.label, 'open')
  const bundle = Object.values(view.edges).filter((e) => e.id !== 'e0')
  assert.equal(bundle.length, 1)
  assert.ok(bundle[0]!.weight === 2 && bundle[0]!.heads === 'both')
  assert.deepEqual(docSchema.parse(s.doc), s.doc)
  // 줄어든 화면에서 옮긴 만큼 화면에서 옮겨지고, 카드 안의 짜임새는 그대로이다.
  const card = view.nodes['back']!
  const moves = Object.values(foldingOf(s.doc).nodes).flatMap((n): Command[] => (n.group?.startsWith('back') ? [{ type: 'move_node', id: n.id, x: n.x, y: n.y + 400 }] : []))
  s.submit(me, unfoldedMoves(s.doc, moves))
  const moved = visible(s.doc).nodes['back']!
  assert.deepEqual([moved.x, moved.y], [card.x, card.y + 400])
  assert.equal(s.doc.nodes['back1']!.y - s.doc.nodes['back2']!.y, open.nodes['back1']!.y - open.nodes['back2']!.y)
  s.undo(me)
  // 옮긴 것이 없으면 좌표가 조금도 달라지지 않는다.
  const still = Object.values(foldingOf(s.doc).nodes).map((n): Command => ({ type: 'move_node', id: n.id, x: n.x, y: n.y }))
  for (const c of unfoldedMoves(s.doc, still)) if (c.type === 'move_node') assert.deepEqual([c.x, c.y], [open.nodes[c.id]!.x, open.nodes[c.id]!.y])
  fold('back', false)
  fold('front', false)
  assert.deepEqual(s.doc, open)
  assert.equal(JSON.stringify(buildScene(s.doc)), scene)
})

test('구역도 접힌다. 시퀀스를 접으면 메시지와 생명선이 남지 않는다', () => {
  const s = new Session(emptyDoc({ template: 'sequence' }))
  s.submit(ai, [
    { type: 'add_node', id: 'x', label: 'X' },
    { type: 'add_node', id: 'y', label: 'Y' },
    { type: 'connect', id: 'm', from: 'x', to: 'y', label: 'hi' },
    { type: 'add_section', id: 'web', label: 'Web', template: 'web-service' },
    { type: 'add_node', id: 'api', label: 'API', zone: 'service', group: 'web' },
    { type: 'add_section', id: 'seq', label: 'Login', template: 'sequence' },
    { type: 'add_node', id: 'a', label: 'A', group: 'seq' },
    { type: 'add_node', id: 'b', label: 'B', group: 'seq' },
    { type: 'connect', id: 'n', from: 'a', to: 'b', label: 'go' },
  ])
  s.submit(me, [
    { type: 'update_group', id: 'web', folded: true },
    { type: 'update_group', id: 'seq', folded: true },
  ])
  const ids = buildScene(s.doc).shapes.map((q) => q.id)
  assert.deepEqual(ids.sort(), ['life:x', 'life:y', 'm', 'seq', 'web', 'x', 'y'])
})
