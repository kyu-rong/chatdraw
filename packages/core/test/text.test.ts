import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NODE_W, Session, buildScene, emptyDoc, docSchema, execute, pickLang, sizeOf, textWidth, wrap, type Doc } from '../src/index.ts'
import { ai, me, noOverlap, shop, web } from './helpers.ts'

const textsOf = (doc: Doc, id: string) =>
  buildScene(doc)
    .shapes.find((s) => s.id === id)!
    .prims.flatMap((p) => (p.kind === 'text' ? [p.text] : []))

test('a long name fits within the given width and number of lines', () => {
  for (const text of ['아주아주긴한글이름을가진결제처리서비스입니다정말로', 'authentication authorization gateway service', 'A'.repeat(80)]) {
    const lines = wrap(text, 14, 120, 3)
    assert.ok(lines.length <= 3)
    for (const l of lines) assert.ok(textWidth(l, 14) <= 120, l)
  }
})

test('a single word shrinks as far as it can to avoid being cut', () => {
  for (const theme of ['clean', 'sketch']) {
    const doc = execute(
      emptyDoc({ theme }),
      [
        { type: 'add_node', id: 'a', label: 'PostgreSQL', x: 0, y: 0 },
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

test('zone titles follow the language of the diagram, not of the viewer', () => {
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

test('an unsupported language falls back to the next preferred one, then to English', () => {
  assert.equal(pickLang(['fr-FR', 'ko-KR', 'en']), 'ko')
  assert.equal(pickLang(['zh-CN', 'en']), 'zh')
  assert.equal(pickLang(['fr', 'xx']), 'en')
  const { lang: _, ...meta } = emptyDoc().meta
  assert.equal(docSchema.parse({ ...emptyDoc(), meta }).meta.lang, 'en')
})

test('long names in many languages do not overflow, and emoji are not cut', () => {
  for (const text of ['ユーザー認証と決済処理を担当するサービス', '用户认证和支付处理服务', 'Zahlungsabwicklungsdienst', 'خدمة معالجة المدفوعات', '👩‍👩‍👧‍👦'.repeat(12)]) {
    const lines = wrap(text, 14, 100, 3)
    for (const line of lines) assert.ok(textWidth(line, 14) <= 100, line)
    assert.ok(!/^\u200d|\u200d…?$/.test(lines.join('\n')))
  }
})

test('a slight overflow widens the box to keep one line, and a large one is split into even lines', () => {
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
    // Shortening the text brings the width back too.
    s.submit(ai, [{ type: 'update_node', id: 'a', note: null }])
    assert.equal(s.doc.nodes['a']!.w, undefined)
  }
})

test('a box moved by a person keeps its width and position when its text changes, and the others widen in place', () => {
  const s = web()
  s.submit(ai, shop)
  s.submit(me, [{ type: 'update_node', id: 'api', x: 272, y: -300 }])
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

test('Chinese text fits the same space in a narrow font that lacks its characters', () => {
  const sizes = (theme: string, label: string) => {
    const s = new Session(emptyDoc({ template: 'free', theme }))
    s.submit(ai, [{ type: 'add_node', id: 'a', label }])
    return buildScene(s.doc).shapes.flatMap((x) => x.prims.flatMap((p) => (p.kind === 'text' ? [p.size] : [])))[0]!
  }
  assert.ok(sizes('sketch', '订单服务') < sizes('sketch', '주문접수'))
  assert.equal(sizes('clean', '订单服务'), sizes('clean', '주문접수'))
})
