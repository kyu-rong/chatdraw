import { boxOf, buildScene, execute, type Actor, type Box, type Chosen, type Command, type Doc } from '@chatdraw/core'
import { z } from 'zod'

const lines = z.array(z.string().max(200)).max(200)

/** What is new and how it connects, written before the details so that everything can be drawn in its final place while the rest arrives. */
export const outlineSchema = z
  .object({
    groups: lines.describe(
      'Every new group in the order of changes: "id", or "id in parent". Add " dashed" when its line is dashed, then " with note" when it has a note, e.g. "zone-a in vpc dashed", "vpc in seoul with note". Leave out a group with "around", and the arrows to it',
    ),
    boxes: lines.describe(
      'Every new box in the order of changes: "id", or "id in place", where place is the innermost group, or the zone if the template has zones. Add " at col,row" when the box has a cell, " x8" for a table with 8 columns, and " picture" for a people: icon, e.g. "api in seoul", "orders x8", "cook at 2,0 picture"',
    ),
    arrows: lines.describe('Every new arrow in the order of changes: "from > to"'),
  })
  .describe('The bare structure of what is new in changes, with the same ids. Only ids, no names. Leave all three empty when nothing is added, or when using add_set or add_section.')

const ID = '([\\w-]+)'
const GROUP = new RegExp(`^${ID}(?: in ${ID})?( dashed)?( with note)?$`)
const BOX = new RegExp(`^${ID}(?: in ${ID})?(?: at (-?\\d+), ?(-?\\d+))?(?: x(\\d+))?( picture)?$`)
const ARROW = new RegExp(`^${ID} > ${ID}$`)

/** The drawing with stand-ins of a usual length for the words that are still to come */
function commandsOf(doc: Doc, outline: z.infer<typeof outlineSchema>): Command[] {
  const read = (pattern: RegExp, line: string) => {
    const found = pattern.exec(line.trim())
    if (!found) throw new Error(`Cannot read "${line}"`)
    return found
  }
  const groups = outline.groups.map((line): Command => {
    const [, id, parent, dashed, note] = read(GROUP, line)
    return { type: 'add_group', id: id!, label: 'Group', ...(parent && { parent }), ...(dashed && { line: 'dashed' }), ...(note && { note: 'Note' }) }
  })
  const known = new Set([...Object.keys(doc.groups), ...groups.map((g) => (g as { id: string }).id)])
  return [
    ...groups,
    ...outline.boxes.map((line): Command => {
      const [, id, place, col, row, columns, picture] = read(BOX, line)
      return {
        type: 'add_node',
        id: id!,
        label: 'Service name',
        ...(place && (known.has(place) ? { group: place } : { zone: place })),
        ...(col && { cell: { col: Number(col), row: Number(row) } }),
        ...(columns ? { columns: Array.from({ length: Math.min(60, Math.max(1, Number(columns))) }, () => 'column_id bigint') } : { note: 'What this one does' }),
        ...(picture && { icon: 'people:meet' }),
      }
    }),
    ...outline.arrows.map((line): Command => {
      const [, from, to] = read(ARROW, line)
      return { type: 'connect', from: from!, to: to!, label: 'what it does' }
    }),
  ]
}

/** Where everything will be, decided before the details are known */
export class Outline {
  readonly chosen: Chosen = new Map()
  /** The part of the canvas that the finished drawing takes */
  readonly frame: Box
  private doc: Doc
  private added: Set<string>

  private constructor(doc: Doc, commands: Command[], actor: Actor) {
    this.doc = execute(doc, commands, actor, this.chosen)
    this.frame = buildScene(this.doc).bounds
    this.added = new Set(commands.flatMap((c) => (c.type === 'add_node' || c.type === 'add_group' ? [c.id] : [])))
  }

  /** undefined if there is nothing to go by. The drawing then appears once all of it has arrived. */
  static of(doc: Doc, raw: unknown, actor: Actor): Outline | undefined {
    const outline = outlineSchema.safeParse(raw).data
    if (!outline?.boxes.length) return
    try {
      return new Outline(doc, commandsOf(doc, outline), actor)
    } catch {
      return // The AI wrote something else than the structure of the drawing.
    }
  }

  /** The same drawing with every box in the middle of its planned place. undefined if it has a box that was not planned. */
  place(doc: Doc): Doc | undefined {
    const nodes = { ...doc.nodes }
    for (const node of Object.values(nodes)) {
      const planned = this.doc.nodes[node.id]
      if (!planned) return
      const [to, now] = [boxOf(planned), boxOf(node)]
      // What matters most is marked last, once everything is there.
      const { emphasis: _later, ...plain } = node
      nodes[node.id] = { ...(this.added.has(node.id) ? plain : node), x: to.x + (to.w - now.w) / 2, y: to.y + (to.h - now.h) / 2 }
    }
    return { ...doc, meta: { ...doc.meta, ...(this.doc.meta.down && { down: true }) }, nodes }
  }

  /** Whether the changes add exactly what was planned. If not, the directions chosen for the outline may not suit them. */
  fits(commands: Command[]) {
    const added = commands.flatMap((c) => (c.type.startsWith('add_') && 'id' in c && !('around' in c && c.around) ? [c.id] : []))
    return added.length === this.added.size && added.every((id) => id && this.added.has(id)) && !commands.some((c) => 'scale' in c && c.scale === 'wide')
  }
}
