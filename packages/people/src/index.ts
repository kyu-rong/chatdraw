import { setCast } from './cast.ts'
import { crowd } from './crowd.ts'
import type { Look } from './look.ts'
import * as feelings from './scenes/01-feelings.ts'
import * as daily from './scenes/02-daily.ts'
import * as places from './scenes/03-places.ts'
import * as health from './scenes/04-gestures-health.ts'
import * as sports from './scenes/05-sports-play.ts'
import * as more from './scenes/06-daily-more.ts'
import * as work from './scenes/07-work.ts'

export type { Look } from './look.ts'
export { type Topic, topics } from './topics.ts'

const scenes = [feelings, daily, places, health, sports, more, work]
  .flatMap(({ scenes }) => scenes)
  .map((scene) => ({ people: ['person'], box: [-80, 0, 160, 222] as [number, number, number, number], ...scene }))

/** Ready-made looks */
export const looks = crowd

/**
 * What people can do. `en`, `ko` and `zh` are the captions. `people` names everyone in the picture, the main person first:
 * 'teach' has a 'teacher' and a 'student'. Someone alone is the 'person'.
 */
export const actions = () => scenes.map(({ name, en, ko, zh, people }) => ({ name, en, ko, zh, people: [...people] }))

/**
 * Draws an action as SVG. `people` gives looks by name, such as { teacher: ann, student: bob }.
 * Everyone else gets a ready-made look, always the same one in the same picture.
 * A scene keeps the clothes that it needs, such as the helmet of a firefighter.
 */
export function draw(name: string, people: Record<string, Look> = {}) {
  const scene = scenes.find((s) => s.name === name)
  if (!scene) throw new Error(`No action '${name}'`)
  setCast(scene, people)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${scene.box.join(' ')}" stroke-linecap="round" stroke-linejoin="round">${scene.draw()}</svg>`
}
