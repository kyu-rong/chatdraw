import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NODE_W, Session, buildScene, emptyDoc, docSchema, execute, pickLang, sizeOf, textWidth, wrap, type Doc } from '../src/index.ts'
import { ai, me, noOverlap, shop, web } from './helpers.ts'

const textsOf = (doc: Doc, id: string) =>
  buildScene(doc)
    .shapes.find((s) => s.id === id)!
    .prims.flatMap((p) => (p.kind === 'text' ? [p.text] : []))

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
