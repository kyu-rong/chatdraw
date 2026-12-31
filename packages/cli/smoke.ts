/** Installs the package the way npx does, in an empty folder, and starts it. Run `pnpm build` first. */
import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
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
const startOn = (port: number) =>
  new Promise<{ failed: boolean; told: string }>((resolve) =>
    execFile(join(dir, 'node_modules/.bin/chatdraw'), ['--no-open'], { env: { ...process.env, HOME: dir, PORT: String(port) }, timeout: 20_000 }, (error, _, told) =>
      resolve({ failed: Boolean(error), told }),
    ),
  )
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
  assert.deepEqual(await startOn(4799), { failed: false, told: '' }, 'The same version opens the one that runs')
  // Up to 0.3.7 it did not tell its version.
  for (const version of ['', '0.0.1']) {
    const other = createServer(({ url }, res) => void (url === '/api/diagrams' ? res.end('[]') : url === '/api/version' && version ? res.end(version) : res.writeHead(404).end())).listen(
      4798,
      '127.0.0.1',
    )
    const { failed, told } = await startOn(4798)
    other.close()
    assert.ok(failed && told.includes('http://localhost:4798') && told.includes(version), 'Another version must not pass for this one')
  }
  console.log(`${file} installs and runs`)
} finally {
  app.kill()
}
