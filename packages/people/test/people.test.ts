import assert from 'node:assert/strict'
import { test } from 'node:test'
// @ts-expect-error: inside the package, without types
import { hairs } from '../src/clothes/hair.mjs'
// @ts-expect-error: inside the package, without types
import { tops } from '../src/clothes/tops.mjs'
import { actions, draw, looks } from '../src/index.mjs'

test('has a name of its own for every action', () => {
  const names = actions().map(({ name }) => name)
  assert.equal(new Set(names).size, names.length)
})

test('draws every action with every look, without broken numbers', () => {
  for (const { name } of actions()) for (const look of looks) assert.doesNotMatch(draw(name, [look]), /NaN|undefined/, name)
})

test('draws every top and every hair style from the front and from the side', () => {
  const [look] = looks
  assert.ok(look)
  // The first faces the reader, the second is seen from the side. Neither asks for clothes of its own.
  for (const name of ['angry', 'argue']) {
    for (const top of Object.keys(tops)) assert.doesNotMatch(draw(name, [{ ...look, top }]), /NaN|undefined/, top)
    for (const hair of Object.keys(hairs)) assert.doesNotMatch(draw(name, [{ ...look, hair }]), /NaN|undefined/, hair)
  }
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
