import { apart, around, groupBoxes, zoneBoxes } from '../geometry/boxes.ts'
import { boxOf, type Box } from '../geometry/geometry.ts'
import { sequenceBoxes } from '../geometry/messages.ts'
import type { Doc } from '../model/model.ts'
import { sectionOf, sectionsOf, slice, type SectionKey } from '../model/sections.ts'
import type { Request } from './index.ts'
import { SCREEN, withPositions, type Point } from './spacing.ts'

/** The positions of sections relative to each other on one canvas */

const SECTION_GAP = 56

/** Keeps the sections changed now where they were, and finds places for displaced and new ones. Sections touched by a person never move. */
export function settle(doc: Doc, before: Doc, touched: Set<SectionKey>, sides: Request['sides']): Doc {
  const main = slice(doc, undefined)
  const mainBoxes = [...Object.values(main.nodes).map(boxOf), ...groupBoxes(main).values(), ...zoneBoxes(main).values(), ...sequenceBoxes(main)]
  const settled = mainBoxes.length ? [around(mainBoxes)] : []
  const [boxes, was] = [groupBoxes(doc), groupBoxes(before)]
  const keys = sectionsOf(doc)
    .map((g) => g.id)
    .filter((key) => boxes.has(key))
  const fixed = (key: string) => {
    const part = slice(doc, key)
    return Object.values(part.nodes).some((n) => n.pinned) || Object.values(part.zones).some((z) => z.x !== undefined) || Object.values(part.groups).some((g) => g.box)
  }
  const free = keys.filter((key) => !fixed(key))
  settled.push(...keys.filter((key) => !free.includes(key)).map((key) => boxes.get(key)!))
  const rank = (key: string) => (!was.has(key) ? 2 : touched.has(key) ? 0 : 1)
  const moved = new Map<string, Point>()
  for (const key of free.sort((a, b) => rank(a) - rank(b))) {
    const box = boxes.get(key)!
    const home = was.get(key)
    const stay = home && { ...box, x: home.x, y: home.y }
    const spot = stay && settled.every((b) => apart(stay, b)) ? stay : { ...box, ...placeSection(box, settled, sides[key]) }
    settled.push(spot)
    const [dx, dy] = [Math.round(spot.x - box.x), Math.round(spot.y - box.y)]
    if (dx || dy) for (const n of Object.values(doc.nodes)) if (sectionOf(doc, n) === key) moved.set(n.id, { x: n.x + dx, y: n.y + dy })
  }
  return withPositions(doc, moved)
}

/** Picks the free spot to the right of or below what exists where the whole appears largest on screen. */
function placeSection({ w, h }: Box, settled: Box[], side?: 'right' | 'below'): Point {
  if (!settled.length) return { x: 0, y: 0 }
  const all = around(settled)
  const spots = [all, ...settled].flatMap((b) => [...(side === 'below' ? [] : [{ x: b.x + b.w + SECTION_GAP, y: b.y }]), ...(side === 'right' ? [] : [{ x: b.x, y: b.y + b.h + SECTION_GAP }])])
  const zoom = (p: Point) => {
    const whole = around([all, { ...p, w, h }])
    return Math.min(SCREEN.w / whole.w, SCREEN.h / whole.h)
  }
  const pad = SECTION_GAP - 1
  return spots.filter((p) => settled.every((b) => apart({ x: p.x - pad, y: p.y - pad, w: w + pad * 2, h: h + pad * 2 }, b))).reduce((a, b) => (zoom(b) > zoom(a) + 1e-6 ? b : a))
}
