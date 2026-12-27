import { crowd } from './crowd.mjs'
import { setCast } from './figure.mjs'
import * as feelings from './scenes/01-feelings.mjs'
import * as daily from './scenes/02-daily.mjs'
import * as places from './scenes/03-places.mjs'
import * as health from './scenes/04-gestures-health.mjs'
import * as sports from './scenes/05-sports-play.mjs'
import * as more from './scenes/06-daily-more.mjs'
import * as work from './scenes/07-work.mjs'

// Every scene, in order. Its position decides who plays it when no looks are given.
const scenes = [feelings, daily, places, health, sports, more, work].flatMap(({ make }) => make().map(({ name, ko }, i) => ({ name, ko, build: () => make()[i] })))

export const looks = crowd

export const actions = () => scenes.map(({ name, ko }) => ({ name, ko }))

export function draw(name, people = []) {
  const n = scenes.findIndex((scene) => scene.name === name)
  if (n < 0) throw new Error(`No action '${name}'`)
  // `at` is where a person stands: in the middle, on the left, on the right or far right.
  setCast((at) => {
    const place = at < 0 ? 0 : at >= 98 ? 3 : at > 0 ? 1 : 2
    return people.length ? people[place % people.length] : crowd[(n * 4 + place) % crowd.length]
  })
  const { svg, box } = scenes[n].build()
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" stroke-linecap="round" stroke-linejoin="round">${svg}</svg>`
}
