import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse } from '../src/chat/markdown.ts'

test('reads bold text, lists, code and links in a reply of the AI', () => {
  assert.deepEqual(parse('Save the **order** in `SQS`\nright away\n\n- One\n- [Two](https://a.b/c)\n3. Three'), [
    { as: 'p', lines: [[{ text: 'Save the ' }, { text: 'order', as: 'strong' }, { text: ' in ' }, { text: 'SQS', as: 'code' }], [{ text: 'right away' }]] },
    { as: 'ul', lines: [[{ text: 'One' }], [{ text: 'Two', href: 'https://a.b/c' }]] },
    { as: 'ol', lines: [[{ text: 'Three' }]], start: 3 },
  ])
})

test('leaves unsafe links and unfinished formatting as written', () => {
  assert.deepEqual(parse('[x](javascript:alert(1)) **unfinished'), [{ as: 'p', lines: [[{ text: '[x](javascript:alert(1)) **unfinished' }]] }])
  assert.deepEqual(parse('```\n- code\n\nend'), [{ as: 'pre', lines: [[{ text: '- code' }], [{ text: '' }], [{ text: 'end' }]] }])
})
