import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vite-plus'

/** The license of every package inside the bundle, because most licenses must be passed on with the code. */
const licenses = {
  name: 'licenses',
  generateBundle(this: { emitFile(file: object): void }, _: unknown, bundle: Record<string, { moduleIds?: string[] }>) {
    const folders = new Map<string, string>()
    for (const { moduleIds = [] } of Object.values(bundle))
      for (const id of moduleIds) {
        const [, folder, name] = id.match(/^\0?(.*\/node_modules\/((?:@[^/]+\/)?[^/]+))\//) ?? []
        if (folder) folders.set(name!, folder)
      }
    const source = [...folders]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, folder]) => {
        const { version, license, author, homepage } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as {
          version: string
          license?: string
          author?: string | { name: string }
          homepage?: string
        }
        const texts = readdirSync(folder).filter((file) => /^(licen[cs]e|notice|copying)/i.test(file))
        if (!license && !texts.length) throw new Error(`${name} has no license`)
        const by = [typeof author === 'object' ? author.name : author, homepage].filter(Boolean).join(', ')
        return [`${name} ${version} (${license ?? 'see below'}) ${by}`, ...texts.map((file) => readFileSync(join(folder, file), 'utf8').trim())].join('\n\n')
      })
    this.emitFile({ type: 'asset', fileName: 'LICENSES.txt', source: source.join(`\n\n${'='.repeat(72)}\n\n`) })
  },
}

export default defineConfig({
  pack: {
    entry: 'src/main.ts',
    fixedExtension: false,
    // Everything goes inside, so npx runs exactly the versions in pnpm-lock.yaml and installs nothing else.
    deps: { alwaysBundle: /./, onlyBundle: false },
    plugins: [licenses],
  },
})
