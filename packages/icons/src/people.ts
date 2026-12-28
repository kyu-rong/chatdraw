import { actions, draw, looks } from '@chatdraw/people'
import type { IconSource } from './index.ts'

const all = new Map(actions().map((action) => [action.name, action]))

/**
 * Pictures of people doing things. An id has a number for each person: "people:teach-1-3" draws the teacher with look 1
 * and the student with look 3. The ids listed here have 0, which the diagram replaces when it gives out the looks.
 */
export const people: IconSource = {
  rank: -1,
  // A box called "Guard" should not turn into a picture by itself, so the name alone is not enough.
  // oxlint-disable-next-line chatdraw/every-language -- the name is the English
  list: () => [...all.values()].map(({ name, ko, zh, people }) => ({ id: `people:${name}${'-0'.repeat(people.length)}`, name: `people-${name}`, ko: `사람 ${ko}`, zh: `人物 ${zh}` })),
  svg(id) {
    const [, name = '', numbers = ''] = id.match(/^people:([a-z-]*[a-z])((?:-\d)+)$/) ?? []
    const action = all.get(name)
    const cast = numbers.slice(1).split('-')
    if (action?.people.length !== cast.length) return
    const svg = draw(name, Object.fromEntries(action.people.flatMap((who, i) => (cast[i] === '0' ? [] : [[who, looks[Number(cast[i]) - 1]!]]))))
    // Icons are drawn in a square.
    const [x, y, w, h] = svg
      .match(/viewBox="([^"]+)"/)![1]!
      .split(' ')
      .map(Number) as [number, number, number, number]
    const side = Math.max(w, h)
    return svg.replace(/viewBox="[^"]+"/, `width="${side}" height="${side}" viewBox="${x - (side - w) / 2} ${y - (side - h)} ${side} ${side}"`)
  },
}
