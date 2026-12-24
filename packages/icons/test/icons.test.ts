import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { IconLibrary } from '../src/index.ts'

const dir = await mkdtemp(join(tmpdir(), 'any-draw-icons-'))
const library = new IconLibrary(dir)
const svg = (size: number) => `<?xml version="1.0"?>\n<!-- 로고 -->\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"/>`

test('개발에 자주 쓰는 아이콘을 첫 번째 결과로 찾는다', () => {
  const expected: Record<string, string> = {
    redis: 'logos:redis',
    postgresql: 'logos:postgresql',
    kafka: 'logos:kafka-icon',
    docker: 'logos:docker-icon',
    kubernetes: 'logos:kubernetes',
    'aws s3': 'logos:aws-s3',
    'aws lambda': 'logos:aws-lambda',
    cloudfront: 'logos:aws-cloudfront',
    mongodb: 'logos:mongodb-icon',
    'next.js': 'logos:nextjs-icon',
    user: 'lucide:user',
  }
  for (const [query, id] of Object.entries(expected)) {
    assert.equal(library.search(query)[0], id, query)
    assert.ok(library.svg(id))
  }
})

test('폴더에 넣은 SVG가 바로 검색되고, 내용이 바뀌면 다른 아이콘이 된다', async () => {
  // macOS는 한글 파일 이름을 자모로 풀어서 돌려주기도 한다.
  await writeFile(join(dir, '스파르타 Redis.svg'.normalize('NFD')), svg(1))
  await writeFile(join(dir, 'note.svg'), 'not an svg')
  const [id] = library.search('스파르타')
  assert.match(id!, /^mine:스파르타-redis-[0-9a-f]{8}$/)
  assert.deepEqual(library.search(''), [id])
  assert.equal(library.svg(id!), svg(1))
  await writeFile(join(dir, '스파르타 Redis.svg'.normalize('NFD')), svg(10))
  assert.notEqual(library.search('스파르타')[0], id)
})

test('같은 이름으로 올려도 기존 파일을 덮어쓰지 않는다', async () => {
  const first = library.own.add('../../Acme Logo.svg', svg(2))
  assert.equal(library.own.add('acme logo', svg(2)), first)
  assert.notEqual(library.own.add('acme logo', svg(3)), first)
  assert.equal(await readFile(join(dir, 'acme-logo.svg'), 'utf8'), svg(2))
  assert.equal(library.own.add('x', '<html/>'), undefined)
})
