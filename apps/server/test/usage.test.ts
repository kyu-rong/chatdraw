import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Use } from '../src/modules/domain/usage/repository/usage.repository.ts'
import { Usage } from '../src/modules/domain/usage/service/usage.service.ts'
import { connect } from '../src/modules/infra/database/database.ts'
import { PrismaUsageRepository } from '../src/modules/infra/database/repositories/prisma-usage.repository.ts'

test('counts each thing once a day, loses nothing when saving fails, and never keeps an address', async () => {
  const saved: Use[] = []
  let broken = true
  const usage = new Usage({
    add: async (uses) => {
      if (broken) throw new Error('no database')
      saved.push(...uses)
    },
  })
  usage.add('open', 'a')
  usage.visit('203.0.113.7', 'Firefox')
  usage.visit('203.0.113.7', 'Firefox')
  usage.visit('203.0.113.8', 'Firefox')
  usage.connect('Claude-Code <script>')
  usage.connect({ name: 'odd' })
  await assert.rejects(usage.save())
  usage.add('open', 'a')
  broken = false
  await usage.save()
  await usage.save()
  const of = (what: Use['what']) => saved.filter((use) => use.what === what).map((use) => use.times)
  assert.deepEqual([of('open'), of('visit'), of('connect')], [[2], [2, 1], [1, 1]])
  assert.deepEqual(
    saved.filter((use) => use.what === 'connect').map((use) => use.by),
    ['claude-code script', 'unknown'],
  )
  assert.ok(!JSON.stringify(saved).includes('203.0.113'))
  for (let i = 0; i < 6000; i++) usage.add('open', `${i}`)
  await usage.save()
  assert.ok(saved.length < 5100)
})

test('only the first page can load Google Analytics', () => {
  const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8')
  assert.match(read('../../web/welcome.html'), /welcome\.ts/)
  for (const page of ['../../web/index.html', '../src/modules/api/diagram/page/page.ts']) assert.doesNotMatch(read(page), /welcome\.ts|google/i, page)
})

const url = process.env['DATABASE_URL']
test('two servers that save at once add up', { skip: !url && 'needs DATABASE_URL' }, async () => {
  const db = connect(url!)
  const uses = new PrismaUsageRepository(db)
  const day = `test ${process.pid}`
  try {
    const many = [1, 2, 3].map((n) => ({ day, what: 'open' as const, by: `'; DROP TABLE uses; -- ${n}`, times: n }))
    await Promise.all(Array.from({ length: 10 }, () => uses.add(many)))
    const found = await db.orm.public.Use.where({ day }).all()
    assert.deepEqual(
      found.map((use) => use.times).sort((a, b) => a - b),
      [10, 20, 30],
    )
  } finally {
    await db.orm.public.Use.where({ day }).deleteAll()
    await db.close()
  }
})
