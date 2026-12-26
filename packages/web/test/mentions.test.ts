import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mentions, type Named } from '../src/chat/mentions.ts'

const names = new Map(['앱', 'DB', '주문 DB', '주문 서비스', 'Order (v2)', 'User'].map((label): [string, Named] => [label, { ids: [label], label }]))
const read = (text: string) => mentions(text, names).map((p) => ('named' in p ? `[${p.named.label}]${p.tail}` : 'product' in p ? `<${p.product}>` : p.text))

test('finds block names and product names in a reply', () => {
  assert.deepEqual(read('주문 서비스가 주문 DB에 저장합니다.'), ['[주문 서비스]가', ' ', '[주문 DB]에', ' 저장합니다.'])
  assert.deepEqual(read('앱스토어, 웹앱, 앱에서는 앱.'), ['앱스토어, 웹앱, ', '[앱]에서는', ' ', '[앱].'])
  assert.deepEqual(read('Send Order (v2) to Users, then User.'), ['<Send>', ' ', '[Order (v2)]', ' to ', '<Users>', ', then ', '[User].'])
  assert.deepEqual(read('Redis를 Amazon SQS와 Next.js. HTTP는 AI'), ['<Redis>', '를 ', '<Amazon SQS>', '와 ', '<Next.js>', '. HTTP는 AI'])
  assert.deepEqual(read('Go to Kafka. Segment the users'), ['Go to ', '<Kafka>', '. Segment the users'])
  assert.deepEqual(mentions('Redis', new Map()), [{ product: 'Redis' }])
  assert.deepEqual(mentions('', names), [])
})

test('names are found in Chinese, which has no spaces between words', () => {
  const zh = new Map(['订单服务', '订单'].map((label): [string, Named] => [label, { ids: [label], label }]))
  const found = mentions('订单服务将数据写入Redis缓存，再更新订单。', zh)
  assert.deepEqual(
    found.map((p) => ('text' in p ? p.text : 'product' in p ? `<${p.product}>` : `[${p.named.label}]${p.tail}`)),
    ['[订单服务]', '将数据写入', '<Redis>', '缓存，再更新', '[订单]。'],
  )
})
