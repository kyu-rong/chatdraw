import assert from 'node:assert/strict'
import { test } from 'node:test'
// @ts-expect-error: inside the package, without types
import { hairs } from '../src/clothes/hair.mjs'
// @ts-expect-error: inside the package, without types
import { tops } from '../src/clothes/tops.mjs'
import { actions, draw, type Look, looks } from '../src/index.mjs'

/** The same look for everyone in the picture */
const all = (people: string[], look: Look) => Object.fromEntries(people.map((who) => [who, look]))

test('has a name of its own for every action', () => {
  const names = actions().map(({ name }) => name)
  assert.equal(new Set(names).size, names.length)
})

test('draws every action with every look, without broken numbers', () => {
  for (const { name, people } of actions()) for (const look of looks) assert.doesNotMatch(draw(name, all(people, look)), /NaN|undefined/, name)
})

test('draws every top and every hair style from the front and from the side', () => {
  const [look] = looks
  assert.ok(look)
  // The first faces the reader, the second is seen from the side. Neither asks for clothes of its own.
  for (const [name, who] of [
    ['angry', 'person'],
    ['argue', 'one'],
  ] as const) {
    for (const top of Object.keys(tops)) assert.doesNotMatch(draw(name, { [who]: { ...look, top } }), /NaN|undefined/, top)
    for (const hair of Object.keys(hairs)) assert.doesNotMatch(draw(name, { [who]: { ...look, hair } }), /NaN|undefined/, hair)
  }
})

test('changes only the person that is named, in every picture with several people', () => {
  const [one, two] = looks
  assert.ok(one && two)
  const mark = '#040506'
  for (const { name, people } of actions().filter(({ people }) => people.length > 1)) {
    const marks = (given: Record<string, Look>) => draw(name, given).split(mark).length - 1
    const each = people.map((who): number => marks({ ...all(people, two), [who]: { ...one, skin: mark } }))
    assert.ok(
      each.every((count) => count > 0),
      `${name}: ${each.join()}`,
    )
    // Nobody is counted twice, so no pose names the wrong person
    assert.equal(
      each.reduce((sum, count) => sum + count),
      marks(all(people, { ...one, skin: mark })),
      name,
    )
  }
})

test('draws the same people each time', () => {
  for (const { name } of actions()) assert.equal(draw(name), draw(name), name)
})

test('rejects an unknown action or person', () => {
  const [look] = looks
  assert.ok(look)
  assert.throws(() => draw('fly to the moon'), /No action/)
  assert.throws(() => draw('teach', { pilot: look }), /No 'pilot' in 'teach': teacher student/)
})
