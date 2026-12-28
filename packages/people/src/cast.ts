import { crowd } from './crowd.ts'
import type { Look } from './look.ts'
import type { Scene } from './scene.ts'

const nobody = (): Look => {
  throw new Error('No scene is being drawn')
}
// ponytail: module state, since scenes call person() directly. Pass the cast along if two drawings are ever made at once.
let look: (who?: string) => Look = nobody
/** Where a scene starts in the crowd. It comes from the name, so that new scenes never change who plays the old ones. */
const start = (name: string) => [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 0)
/** Gives everyone in a scene a look: the given one, or the next in the crowd with what the scene has in `looks`. */
export const setCast = ({ name, people, looks }: Scene & { people: string[] }, given: Record<string, Look>) => {
  const check = (who: string | undefined) => {
    if (who === undefined || !people.includes(who)) throw new Error(`No '${who}' in '${name}': ${people.join(' ')}`)
    return who
  }
  Object.keys(given).forEach(check)
  look = (who = people.length > 1 ? undefined : people[0]) => given[check(who)] ?? { ...crowd[(start(name) + people.indexOf(check(who))) % crowd.length]!, ...looks?.[check(who)] }
}
/** How the person that a pose names looks */
export const lookOf = (who?: string) => look(who)
