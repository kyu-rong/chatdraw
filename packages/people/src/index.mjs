import { setCast } from './cast.mjs'
import { crowd } from './crowd.mjs'
import * as feelings from './scenes/01-feelings.mjs'
import * as daily from './scenes/02-daily.mjs'
import * as places from './scenes/03-places.mjs'
import * as health from './scenes/04-gestures-health.mjs'
import * as sports from './scenes/05-sports-play.mjs'
import * as more from './scenes/06-daily-more.mjs'
import * as work from './scenes/07-work.mjs'

export { topics } from './topics.mjs'

/**
 * A scene is { name, en, ko, zh, people, looks, box, draw }. `people` names everyone in it, the main person first, and each pose says
 * `who` it is. A scene with one person leaves both out. `looks` says how someone looks unless a drawing gives another
 * look. Only what the action needs, such as the scrubs of a nurse, belongs in the `must` of a pose.
 */
const scenes = [feelings, daily, places, health, sports, more, work].flatMap(({ scenes }) => scenes).map((scene) => ({ people: ['person'], box: [-80, 0, 160, 222], ...scene }))

export const looks = crowd

export const actions = () => scenes.map(({ name, en, ko, zh, people }) => ({ name, en, ko, zh, people: [...people] }))

export function draw(name, people = {}) {
  const scene = scenes.find((s) => s.name === name)
  if (!scene) throw new Error(`No action '${name}'`)
  setCast(scene, people)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${scene.box.join(' ')}" stroke-linecap="round" stroke-linejoin="round">${scene.draw()}</svg>`
}
