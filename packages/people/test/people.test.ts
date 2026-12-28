import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { skins } from '@chatdraw/colors'
import { type HairName, hairs } from '../src/clothes/hair.ts'
import { type TopName, tops } from '../src/clothes/tops.ts'
import { actions, draw, type Look, looks, topics } from '../src/index.ts'

/** The same look for everyone in the picture */
const all = (people: string[], look: Look) => Object.fromEntries(people.map((who) => [who, look]))

test('has a name of its own for every action', () => {
  const names = actions().map(({ name }) => name)
  assert.equal(new Set(names).size, names.length)
})

test('has a caption for every action in every language', () => {
  for (const { name, en, ko, zh } of actions()) {
    assert.match(en, /^[A-Z][A-Za-z' -]+$/, name)
    assert.match(ko, /[가-힣]/, name)
    assert.match(zh, /^(?=.*\p{Script=Han})[^가-힣]+$/u, name)
  }
  for (const lang of ['en', 'ko', 'zh'] as const) {
    const captions = actions().map((action) => action[lang])
    assert.deepEqual(
      captions.filter((caption, i) => captions.indexOf(caption) !== i),
      [],
      lang,
    )
  }
})

test('puts every action in one topic, so that a person can find it without searching', () => {
  const { often, ...rest } = topics
  const names = actions().map(({ name }) => name)
  assert.deepEqual(Object.values(rest).flat().sort(), names.toSorted())
  for (const name of often) assert.ok(names.includes(name), name)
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
    for (const top of Object.keys(tops) as TopName[]) assert.doesNotMatch(draw(name, { [who]: { ...look, top } }), /NaN|undefined/, top)
    for (const hair of Object.keys(hairs) as HairName[]) assert.doesNotMatch(draw(name, { [who]: { ...look, hair } }), /NaN|undefined/, hair)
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

test('no scene changes who someone is: skin, hair and top always come from the look', () => {
  const look: Look = { skin: '#010101', hair: 'wavy', dye: '#020202', specs: false, beard: false, top: 'sweater', shirt: '#030303', pants: '#040404' }
  const others = { skin: '#0a0a0a', beard: true, specs: true, dye: '#0b0b0b', hair: 'hijab', top: 'vest', shirt: '#0c0c0c' }
  // Only these may cover something: a uniform, sportswear, a mask, goggles or a bath. A hat goes over the hair. Think twice before adding to them.
  const uniform =
    'delivery/courier doctor/doctor bus/driver vaccinate/nurse massage/therapist fence/one fence/other wrestle/one wrestle/other swim ballet sauna firefight judge traffic guard disinfect'
  const masked = 'fence/one fence/other swim'
  const covered = {
    skin: '',
    beard: `${masked} wrestle/one wrestle/other`,
    specs: `${masked} wrestle/one wrestle/other ski snowboard vr`,
    dye: masked,
    hair: masked,
    top: `${uniform} cook tai-chi basketball surf bath sleep experiment massage/client vaccinate/patient fly-plane`,
    shirt: `${uniform} tai-chi sleep experiment massage/client fly-plane`,
  }
  for (const [key, other] of Object.entries(others)) {
    const same = actions().flatMap(({ name, people }) =>
      people.filter((who) => draw(name, { [who]: look }) === draw(name, { [who]: { ...look, [key]: other } })).map((who) => (people.length > 1 ? `${name}/${who}` : name)),
    )
    assert.deepEqual(same.toSorted(), covered[key as keyof typeof covered].split(' ').filter(Boolean).toSorted(), key)
  }
})

test('every hand has the skin of its person, also the fingers that a scene draws by itself', () => {
  const [look] = looks
  assert.ok(look)
  const fixed = actions().filter(({ name, people }) => {
    const svg = draw(name, all(people, { ...look, skin: '#010203' }))
    return Object.values(skins).some((skin) => svg.includes(skin))
  })
  // Babies, pupils and the faces on a screen are not in `people`
  assert.deepEqual(
    fixed.map(({ name }) => name),
    ['video', 'baby', 'stroller', 'teach-class'],
  )
})

test('gives each role to the right person', () => {
  // Drawn from back to front: the clerk stands behind the counter, and the one who refuses is on the right
  const order = (name: string, first: string, second: string) => {
    const wears = (shirt: string): Look => ({ skin: '#eebd92', hair: 'short', dye: '#5b3a28', top: 'tee', shirt })
    const svg = draw(name, { [first]: wears('#010101'), [second]: wears('#020202') })
    assert.ok(svg.indexOf('#010101') < svg.indexOf('#020202'), name)
  }
  order('pay', 'clerk', 'customer')
  order('refuse', 'asker', 'refuser')
})

test('takes every color from @chatdraw/colors', () => {
  const src = fileURLToPath(new URL('../src/', import.meta.url))
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts'))
  assert.deepEqual(
    files.filter((file) => /#[0-9a-f]{3,8}['"`\s;]/i.test(readFileSync(join(src, file), 'utf8'))),
    [],
    'use a name from semantic.ts in packages/colors, or palette.ts for something that is only a color',
  )
  // A color that does not exist
  for (const { name } of actions()) assert.doesNotMatch(draw(name), /undefined/, name)
})

test('the nine looks stay as they are', () => {
  // Saved diagrams keep only the number of a look. Changing one, or the order, would change the people in them.
  assert.deepEqual(
    looks.map(({ skin, hair, dye, top, shirt }) => [skin, hair, dye, top, shirt].join(' ')),
    [
      '#f8cda9 fringe #1c1c1c shirt #cfe0ff',
      '#b0764b curly #1c1c1c stripe #ffffff',
      '#ffe6d5 wavy #c8552d cardigan #4f8265',
      '#c98d5e bun #1c1c1c turtle #edb944',
      '#e0a878 pomp #7a4a2a hoodie #c6cad1',
      '#c98d5e hijab #a9c49d sweater #fff1d6',
      '#99623f braids #1c1c1c overalls #f08f7a',
      '#ffe6d5 messy #f2c65a vest #8d9663',
      '#f8cda9 bangs #7a4a2a tee #e0d6ff',
    ],
  )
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
