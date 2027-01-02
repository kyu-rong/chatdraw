import assert from 'node:assert/strict'
import { test } from 'node:test'
import { agentTools, hintsOf } from '../src/index.ts'

test('an AI app can tell what each tool does', () => {
  assert.deepEqual(
    agentTools.map(hintsOf).map(({ title, annotations }) => [title, annotations.readOnlyHint, annotations.destructiveHint, annotations.openWorldHint]),
    [
      ['Open diagram', false, false, false],
      ['Read diagram', true, false, false],
      ['Search icons', true, false, false],
      ['Edit diagram', false, true, false],
    ],
  )
})
