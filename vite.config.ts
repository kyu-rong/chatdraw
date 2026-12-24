import { defineConfig } from 'vite-plus'

export default defineConfig({
  fmt: { semi: false, singleQuote: true, printWidth: 200, ignorePatterns: ['**/*.md', 'pnpm-lock.yaml'] },
  lint: {
    options: { typeAware: true },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'typescript/no-floating-promises': ['warn', { allowForKnownSafeCalls: [{ from: 'package', package: 'node:test', name: ['test', 'after'] }] }],
      // 이 코드에서 일부러 쓰는 표기이거나 잘못 짚은 경고이다.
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
    // 하나가 실패해도 나머지를 끝까지 돌려 무엇이 실패했는지 한 번에 보여 준다.
    bail: false,
    // 모두 동시에 돌리고, 바뀐 파일이 없는 단계는 지난 결과를 그대로 쓴다.
    tasks: { ci: { command: [], dependsOn: ['format', 'lint', 'types', 'test', 'build'] } },
  },
})
