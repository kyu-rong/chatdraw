import { actor, type Actor } from './body/person.ts'
import { crowd } from './crowd.ts'
import type { Look } from './look.ts'
import type { Scene } from './scene.ts'

/** Where a scene starts in the crowd. It comes from the name, so that new scenes never change who plays the old ones. */
const start = (name: string) => [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 0)
/** Everyone in a scene, by name. They have the given look, or the next in the crowd with what the scene has in `looks`. */
export function castOf({ name, people, looks }: Scene, given: Record<string, Look>): Record<string, Actor> {
  for (const who of Object.keys(given)) if (!people.includes(who)) throw new Error(`No '${who}' in '${name}': ${people.join(' ')}`)
  return Object.fromEntries(people.map((who, i) => [who, actor(given[who] ?? { ...crowd[(start(name) + i) % crowd.length]!, ...looks[who] })]))
}
