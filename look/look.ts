import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { IconLibrary } from '../packages/icons/src/index.ts'
import type { Doc } from '../packages/core/src/index.ts'
import { drawings, type Drawing } from './drawings.ts'

/**
 * Shows every drawing that a change makes look different, before and after, without saying which is which.
 * Numbers tell whether something broke. Only a person can tell which one looks better, and why, so the page asks for both.
 *
 * Run: vpr look [before] [after]. Without "after" it takes the files as they are now, and without "before" origin/main.
 */

const root = join(import.meta.dirname, '..')
const [before = 'origin/main', after] = process.argv.slice(2)
type Core = typeof import('../packages/core/src/index.ts')
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, maxBuffer: 1 << 28 })
const temp = mkdtempSync(join(tmpdir(), 'chatdraw-look-'))
process.on('exit', () => rmSync(temp, { recursive: true, force: true }))
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit())

/** The engine of another commit. It uses the packages that are installed now. */
async function coreAt(ref: string): Promise<Core> {
  const dir = mkdtempSync(join(temp, 'core-'))
  execFileSync('tar', ['-x', '-C', dir], { input: git('archive', ref, 'packages/core') })
  symlinkSync(join(root, 'packages/core/node_modules'), join(dir, 'packages/core/node_modules'))
  return import(join(dir, 'packages/core/src/index.ts'))
}

const icons = new IconLibrary('')
function draw(core: Core, { template, steps }: Drawing) {
  const session = new core.Session(core.emptyDoc({ template }))
  for (const step of steps) {
    const byHand = 'byHand' in step
    const commands = (byHand ? step.byHand : step).map((c) => ('icon' in c && c.icon ? { ...c, icon: icons.pick(c.icon) } : c))
    session.submit({ kind: byHand ? 'human' : 'agent', id: 'look', name: '' }, commands as Parameters<typeof session.submit>[1])
  }
  const doc = core.visible(session.doc)
  const svg = core.toSvg(core.buildScene(doc), (id, ink) => {
    const svg = icons.svg(id)
    return svg && `data:image/svg+xml;base64,${Buffer.from(ink ? core.inked(svg, ink) : svg).toString('base64')}`
  })
  return { svg, numbers: measure(core, doc) }
}

/** What can be counted. It is shown only after the picks, so that it does not sway them. */
function measure(core: Core, doc: Doc) {
  const routes = [...core.routeEdges(doc)]
  const legs = routes.map(([, points]) => points.slice(1).map((q, i) => [points[i]!, q] as const))
  type Leg = (typeof legs)[number][number]
  const between = (v: number, a: number, b: number) => v > Math.min(a, b) && v < Math.max(a, b)
  const cross = ([p, q]: Leg, [r, s]: Leg) => p[1] === q[1] && r[0] === s[0] && between(r[0], p[0], q[0]) && between(p[1], r[1], s[1])
  const sides = new Map<string, Set<string>>()
  for (const [id, [p, q]] of routes) {
    const from = doc.edges[id]!.from
    sides.set(from, (sides.get(from) ?? new Set()).add(`${Math.sign(q![0] - p![0])} ${Math.sign(q![1] - p![1])}`))
  }
  const { w, h } = core.buildScene(doc).bounds
  return {
    bends: routes.reduce((sum, [, points]) => sum + points.length - 2, 0),
    crossings: legs.reduce((sum, a, i) => sum + legs.slice(0, i).reduce((n, b) => n + a.reduce((m, x) => m + b.filter((y) => cross(x, y) || cross(y, x)).length, 0), 0), 0),
    flaws: core.flaws(doc),
    length: Math.round(legs.flat().reduce((sum, [p, q]) => sum + Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]), 0)),
    sides: [...sides.values()].filter((s) => s.size > 1).length,
    size: `${Math.round(w)} × ${Math.round(h)}`,
  }
}

const [was, is] = [await coreAt(before), after ? await coreAt(after) : ((await import('../packages/core/src/index.ts')) as Core)]
const all = Object.entries(drawings).map(([name, d]) => ({ name, pair: [draw(was, d), draw(is, d)] as const }))
const changed = all.filter(({ pair: [a, b] }) => a.svg !== b.svg).map((d) => ({ ...d, swapped: Math.random() < 0.5 }))
if (!changed.length) {
  console.log(`All ${all.length} drawings look the same.`)
  process.exit()
}

const shown = changed.map(({ name, pair, swapped }) => ({ name, pictures: (swapped ? [...pair].reverse() : pair).map((p) => p.svg) }))
interface Pick {
  pick: 'before' | 'after' | 'same'
  /** How large the difference is, and why, in the words of the person */
  much?: 'big' | 'small'
  why?: string
}
const picks = new Map<string, Pick & { numbers: Record<'before' | 'after', ReturnType<typeof measure>> }>()
const server = createServer(async (req, res) => {
  if (req.method === 'POST' && req.headers['sec-fetch-site'] === 'same-origin') {
    const { index, side, much, why } = JSON.parse((await req.setEncoding('utf8').toArray()).join('')) as { index: number; side: 0 | 1 | null } & Omit<Pick, 'pick'>
    const { name, swapped, pair } = changed[index]!
    const pick = side === null ? 'same' : (side === 1) === swapped ? 'before' : 'after'
    picks.set(name, { pick, ...(much && { much }), ...(why && { why }), numbers: { before: pair[0].numbers, after: pair[1].numbers } })
    if (picks.size < changed.length) return void res.end()
    const line = {
      at: new Date().toISOString(),
      before: git('rev-parse', '--short', before).toString().trim(),
      after: after ? git('rev-parse', '--short', after).toString().trim() : 'files',
      picks: Object.fromEntries(picks),
    }
    appendFileSync(join(import.meta.dirname, 'picks.jsonl'), JSON.stringify(line) + '\n')
    console.log(JSON.stringify(line.picks, null, 2))
    res.end(JSON.stringify(line.picks), () => process.exit())
    return
  }
  res.setHeader('content-type', 'text/html; charset=utf-8')
  res.end(readFileSync(join(import.meta.dirname, 'page.html'), 'utf8').replace('[/* drawings */]', () => JSON.stringify(shown).replaceAll('<', '\\u003c')))
})
server.listen(0, '127.0.0.1', () => console.log(`${changed.length} of ${all.length} drawings changed. Pick the better ones: http://localhost:${(server.address() as { port: number }).port}`))
