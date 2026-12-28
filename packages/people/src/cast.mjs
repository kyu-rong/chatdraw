import { crowd } from './crowd.mjs'
// ponytail: module state, since scenes call person() directly. Pass the cast along if two drawings are ever made at once.
let look = () => ({})
/** Where a scene starts in the crowd. It comes from the name, so that new scenes never change who plays the old ones. */
const start = (name) => [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 0)
/** Gives everyone in a scene a look: the given one, or the next in the crowd with what the scene has in `looks`. */
export const setCast = ({ name, people, looks }, given) => {
  const check = (who) => {
    if (!people.includes(who)) throw new Error(`No '${who}' in '${name}': ${people.join(' ')}`)
    return who
  }
  Object.keys(given).forEach(check)
  look = (who = people.length > 1 ? undefined : people[0]) => given[check(who)] ?? { ...crowd[(start(name) + people.indexOf(who)) % crowd.length], ...looks?.[who] }
}
/** How the person that a pose names looks */
export const lookOf = (who) => look(who)
