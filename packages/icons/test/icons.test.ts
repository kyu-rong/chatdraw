import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import logos from '@iconify-json/logos/icons.json' with { type: 'json' }
import { IconLibrary } from '../src/index.ts'

const icons = logos.icons as Record<string, { width?: number; height?: number }>

const dir = await mkdtemp(join(tmpdir(), 'chatdraw-icons-'))
const library = new IconLibrary(dir)
const svg = (size: number) => `<?xml version="1.0"?>\n<!-- logo -->\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"/>`

test('finds icons common in development as the first result', () => {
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

test('finds people by Korean and Chinese words, whatever the ending', () => {
  const expected = { 걷기: 'walk-0', 걷다: 'walk-0', 요리하기: 'cook-0', 커피: 'coffee-work-0', 회의: 'meet-0-0-0', 아기: 'baby-0' }
  for (const [query, id] of Object.entries(expected)) assert.ok(library.search(query).includes(`people:${id}`), `${query}: ${library.search(query).join(' ')}`)
  for (const [query, id] of [
    ['付款', 'pay'],
    ['开会', 'meet'],
  ] as const)
    assert.ok(library.search(query).includes(`people:${id}${id === 'pay' ? '-0-0' : '-0-0-0'}`), query)
  assert.match(library.search('사람', 24).join(' '), /^(people:[a-z-]+[-\d]+ ?){24}$/)
})

test('an SVG put in the folder can be searched right away, and becomes another icon when its contents change', async () => {
  // macOS sometimes returns Korean file names decomposed into individual letters.
  await writeFile(join(dir, '우리회사 Redis.svg'.normalize('NFD')), svg(1))
  await writeFile(join(dir, 'note.svg'), 'not an svg')
  const [id] = library.search('우리회사')
  assert.match(id!, /^mine:우리회사-redis-[0-9a-f]{8}$/)
  assert.deepEqual(library.search(''), [id])
  assert.equal(library.svg(id!), svg(1))
  await writeFile(join(dir, '우리회사 Redis.svg'.normalize('NFD')), svg(10))
  assert.notEqual(library.search('우리회사')[0], id)
})

test('uploading under the same name does not overwrite the existing file', async () => {
  const first = library.own.add('../../Acme Logo.svg', svg(2))
  assert.equal(library.own.add('acme logo', svg(2)), first)
  assert.notEqual(library.own.add('acme logo', svg(3)), first)
  assert.equal(await readFile(join(dir, 'acme-logo.svg'), 'utf8'), svg(2))
  assert.equal(library.own.add('x', '<html/>'), undefined)
})

test('a long logo fills more of its square than a square one, so that it does not look small beside it', () => {
  // The height and width of the logos themselves are 1.6 to 1 and about 1 to 1.
  const sideOf = (id: string) => Number(/viewBox="\S+ \S+ (\S+) \1"/.exec(library.svg(id)!)![1])
  const { oxc, vite } = { oxc: sideOf('logos:oxc-icon'), vite: sideOf('logos:vitejs') }
  const wide = (id: string) => icons[id]!.width ?? 256
  assert.equal(Math.round((wide('oxc-icon') / oxc) * 100), 100)
  assert.ok(Math.max(wide('vitejs'), icons['vitejs']!.height ?? 256) / vite < 0.95)
})

test('picking a single icon by name accepts only a certain match', () => {
  const expected: Record<string, string | undefined> = {
    redis: 'logos:redis',
    'Next.js': 'logos:nextjs-icon',
    'credit card': 'lucide:credit-card',
    'lucide:credit-card': 'lucide:credit-card',
    'apache kafka': 'logos:kafka-icon',
    'Amazon S3': 'logos:aws-s3',
    ecs: 'logos:aws-ecs',
    vite: 'logos:vite-icon',
    oxc: 'logos:oxc-icon',
    cloudflare: 'logos:cloudflare-icon',
    biome: 'logos:biomejs-icon',
    nest: 'logos:nestjs',
    nestjs: 'logos:nestjs',
    stripe: undefined, // Only the word is there, which would repeat the name of the box.
    terminal: 'lucide:terminal',
    'terminal logo': 'logos:terminal',
    github: 'logos:github-icon',
    customer: undefined, // This is not the logo of customer.io.
    'api gateway': undefined, // Nothing says that it is an AWS product.
    '': undefined,
  }
  for (const [name, id] of Object.entries(expected)) assert.equal(library.pick(name), id, name)
})
