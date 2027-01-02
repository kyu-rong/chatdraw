import { defineConfig } from 'vite-plus'

/** Layers of folders. A folder can only import from the ones before it. */
const layers = {
  core: ['model', 'geometry', 'routing', 'layout', 'commands', 'render'],
  'npx-server': ['rooms', 'ai', 'http'],
  web: ['shared', 'canvas', 'editor', 'ui', 'chat'],
}
const directions = Object.entries(layers).flatMap(([name, folders]) =>
  folders.map((folder, i) => ({
    files: [`{apps,packages}/${name}/src/${folder}/**`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [...folders.slice(i + 1).map((above) => `../${above}/**`), '../*.ts'],
              message: `${folder} can only import from ${[...folders.slice(0, i), folder].join(', ')}. See "Folders and dependency direction" in docs/architecture.md.`,
            },
          ],
        },
      ] as ['error', object],
    },
  })),
)

// The hosted server: api and infra both depend on domain, and domain on neither. See "The web server" in docs/architecture.md.
const allowed = { common: ['common'], domain: ['domain', 'common'], infra: ['infra', 'domain', 'common'], api: ['api', 'domain', 'common'] }
const modules = Object.entries(allowed).map(([name, may]) => ({
  files: [`apps/server/src/modules/${name}/**`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: [
              ...['common', 'domain', 'infra', 'api', 'bootstrap'].filter((other) => !may.includes(other)).map((other) => `**/${other}/**`),
              // The rules of the domain stay the same whatever framework or database is around them.
              ...(name === 'domain' ? ['@nestjs/*', '@prisma/*', '@modelcontextprotocol/*'] : []),
            ],
            message: `${name} can only import from ${may.join(', ')}. See "The web server" in docs/architecture.md.`,
          },
        ],
      },
    ] as ['error', object],
  },
}))

export default defineConfig({
  fmt: { semi: false, singleQuote: true, printWidth: 200, ignorePatterns: ['**/*.md', 'pnpm-lock.yaml', 'apps/server/prisma/contract.*', 'apps/server/migrations/**'] },
  lint: {
    // Written by Prisma
    ignorePatterns: ['apps/server/prisma/contract.d.ts', 'apps/server/migrations/**'],
    options: { typeAware: true },
    plugins: ['typescript', 'unicorn', 'oxc', 'import'],
    jsPlugins: ['./lint.mjs'],
    overrides: [...directions, ...modules, { files: ['apps/web/src/**'], rules: { 'chatdraw/translated': 'error' } }],
    rules: {
      'import/no-cycle': 'error',
      'chatdraw/every-language': 'error',
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'typescript/no-floating-promises': ['warn', { allowForKnownSafeCalls: [{ from: 'package', package: 'node:test', name: ['test', 'after'] }] }],
      // Notation used here on purpose, or false alarms.
      'no-unused-expressions': 'off',
      'no-unused-private-class-members': 'off',
      'typescript/no-base-to-string': 'off',
      'typescript/no-meaningless-void-operator': 'off',
      'typescript/no-misused-spread': 'off',
      'typescript/unbound-method': 'off',
      'unicorn/no-invalid-fetch-options': 'off',
      'unicorn/no-useless-spread': 'off',
    },
  },
  run: {
    cache: { scripts: true },
    // Runs the rest even if one fails, to show everything that failed at once.
    bail: false,
    // Runs everything in parallel, and reuses the last result for steps whose files did not change.
    tasks: {
      ci: { command: [], dependsOn: ['format', 'lint', 'types', 'test', 'build', 'server:build', 'docs:build'] },
      // It asks a person, so an earlier result says nothing.
      compare: { command: 'node look/look.ts', cache: false },
    },
  },
})
