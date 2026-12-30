/** Installs the package the way npx does, in an empty folder, and starts it. Run `pnpm build` first. */
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'chatdraw-'))
const npm = (cwd: string, ...args: string[]) => execFileSync('npm', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
const file = npm(import.meta.dirname, 'pack', '--silent', '--pack-destination', dir).trim()
writeFileSync(join(dir, 'package.json'), '{}')
npm(dir, 'install', '--no-audit', '--no-fund', join(dir, file))
const installed = readdirSync(join(dir, 'node_modules')).filter((name) => !name.startsWith('.'))
assert.deepEqual(installed, ['chatdraw'], 'Installing chatdraw must not install any other package')

const origin = 'http://localhost:4799'
// vpr asks for colors in CI, which would hide whether chatdraw leaves them out by itself.
const app = spawn(join(dir, 'node_modules/.bin/chatdraw'), ['--no-open', join(dir, 'diagrams')], {
  env: { ...process.env, HOME: dir, PORT: '4799', FORCE_COLOR: undefined },
  stdio: ['ignore', 'pipe', 'inherit'],
})
try {
  const shown = await new Promise<string>((resolve, reject) => {
    app.stdout.once('data', (data) => resolve(String(data)))
    app.once('exit', (code) => reject(new Error(`chatdraw exited with code ${code}`)))
    setTimeout(() => reject(new Error('chatdraw did not start')), 20_000).unref()
  })
  assert.ok(shown.includes(origin))
  assert.ok(!shown.includes('\x1b'), 'Colors do not belong in a file')
  for (const path of ['/', '/api/ai', '/api/icons?q=redis', '/icons/people/people%3Awalk-1']) assert.equal((await fetch(origin + path)).status, 200, path)
  console.log(`${file} installs and runs`)
} finally {
  app.kill()
}
