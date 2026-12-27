import assert from 'node:assert/strict'
import { test } from 'node:test'
import { actions, draw, looks } from '../src/index.mjs'

test('has a name of its own for every action', () => {
  const names = actions().map(({ name }) => name)
  assert.equal(new Set(names).size, names.length)
})

test('draws every action with every look, without broken numbers', () => {
  for (const { name } of actions()) for (const look of looks) assert.doesNotMatch(draw(name, [look]), /NaN|undefined/, name)
})

test('draws the same action with another look', () => {
  const [one, two] = looks
  assert.ok(one && two)
  assert.notEqual(draw('phone', [one]), draw('phone', [two]))
  assert.equal(draw('phone', [one]), draw('phone', [one]))
})

test('rejects an unknown action', () => {
  assert.throws(() => draw('fly to the moon'), /No action/)
})
