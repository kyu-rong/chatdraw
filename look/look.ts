import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { IconLibrary } from '../packages/icons/src/index.ts'
import { drawings, type Drawing } from './drawings.ts'

/**
 * Shows every drawing that a change makes look different, before and after, without saying which is which.
 * Numbers tell whether something broke. Only a person can tell which one looks better.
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
  return core.toSvg(core.buildScene(core.visible(session.doc)), (id, ink) => {
    const svg = icons.svg(id)
    return svg && `data:image/svg+xml;base64,${Buffer.from(ink ? core.inked(svg, ink) : svg).toString('base64')}`
  })
}

const [was, is] = [await coreAt(before), after ? await coreAt(after) : ((await import('../packages/core/src/index.ts')) as Core)]
const all = Object.entries(drawings).map(([name, d]) => ({ name, pair: [draw(was, d), draw(is, d)] as const }))
const changed = all.filter(({ pair: [a, b] }) => a !== b).map((d) => ({ ...d, swapped: Math.random() < 0.5 }))
if (!changed.length) {
  console.log(`All ${all.length} drawings look the same.`)
  process.exit()
}

const shown = changed.map(({ name, pair, swapped }) => ({ name, pictures: swapped ? [...pair].reverse() : pair }))
const picks = new Map<string, string>()
const server = createServer(async (req, res) => {
  if (req.method === 'POST' && req.headers['sec-fetch-site'] === 'same-origin') {
    const { index, side } = JSON.parse((await req.setEncoding('utf8').toArray()).join('')) as { index: number; side: 0 | 1 | null }
    const { name, swapped } = changed[index]!
    picks.set(name, side === null ? 'same' : (side === 1) === swapped ? 'before' : 'after')
    if (picks.size < changed.length) return void res.end()
    const line = {
      at: new Date().toISOString(),
      before: git('rev-parse', '--short', before).toString().trim(),
      after: after ? git('rev-parse', '--short', after).toString().trim() : 'files',
      picks: Object.fromEntries(picks),
    }
    appendFileSync(join(import.meta.dirname, 'picks.jsonl'), JSON.stringify(line) + '\n')
    console.log(line.picks)
    res.end(JSON.stringify(line.picks), () => process.exit())
    return
  }
  res.setHeader('content-type', 'text/html; charset=utf-8')
  res.end(readFileSync(join(import.meta.dirname, 'page.html'), 'utf8').replace('[/* drawings */]', () => JSON.stringify(shown).replaceAll('<', '\\u003c')))
})
server.listen(0, '127.0.0.1', () => console.log(`${changed.length} of ${all.length} drawings changed. Pick the better ones: http://localhost:${(server.address() as { port: number }).port}`))
