import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse } from '../src/chat/markdown.ts'

test('AI 답의 굵은 글씨, 목록, 코드, 링크를 읽는다', () => {
  assert.deepEqual(parse('**주문**을 `SQS`에\n저장\n\n- 하나\n- [둘](https://a.b/c)\n3. 셋'), [
    { as: 'p', lines: [[{ text: '주문', as: 'strong' }, { text: '을 ' }, { text: 'SQS', as: 'code' }, { text: '에' }], [{ text: '저장' }]] },
    { as: 'ul', lines: [[{ text: '하나' }], [{ text: '둘', href: 'https://a.b/c' }]] },
    { as: 'ol', lines: [[{ text: '셋' }]], start: 3 },
  ])
})

test('안전하지 않은 링크와 쓰는 중인 서식은 글자 그대로 둔다', () => {
  assert.deepEqual(parse('[x](javascript:alert(1)) **쓰는 중'), [{ as: 'p', lines: [[{ text: '[x](javascript:alert(1)) **쓰는 중' }]] }])
  assert.deepEqual(parse('```\n- 코드\n\n끝'), [{ as: 'pre', lines: [[{ text: '- 코드' }], [{ text: '' }], [{ text: '끝' }]] }])
})
