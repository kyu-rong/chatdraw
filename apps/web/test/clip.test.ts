import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyDoc, execute, type Command } from '@chatdraw/core'
import { cloneOf } from '../src/editor/clip.ts'

const me = { kind: 'human', id: 'me', name: 'Me' } as const

test('a box that was moved into the group its arrow points to does not stop the copy', () => {
  const box = (id: string, x: number, group?: string): Command => ({ type: 'add_node', id, label: id, x, y: 0, ...(group && { group }) })
  const empty = emptyDoc({ template: 'free' })
  let doc = execute(
    empty,
    [{ type: 'add_group', id: 'library', label: 'Library' }, box('shelf', 0, 'library'), box('desk', 300, 'library'), box('reader', 700), { type: 'connect', from: 'reader', to: 'library' }],
    me,
  )
  doc = execute(doc, [{ type: 'update_node', id: 'reader', group: 'library' }], me)
  const clip = { nodes: Object.values(doc.nodes), edges: Object.values(doc.edges), groups: Object.values(doc.groups) }
  const copy = execute(empty, cloneOf(clip, { x: 0, y: 0 }, new Map(), empty), me)
  assert.equal(Object.keys(copy.nodes).length, 3)
  assert.equal(Object.keys(copy.groups).length, 1)
})
