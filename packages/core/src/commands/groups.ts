import { z } from 'zod'
import { zoneBoxes } from '../geometry/boxes.ts'
import { type Group } from '../model/model.ts'
import { sectionOf, sectionOfGroup, templateIn, zoneAt } from '../model/sections.ts'
import { templates } from '../model/templates.ts'
import { CommandError, define, drawsSets, fitting, groupOf, patched, putGroup, requireNew } from './define.ts'
import { coord, fill, icon, id, label, note, nullable, shapeLook, size } from './fields.ts'

const groupLook = {
  emphasis: z.boolean().optional().describe('Use when the whole group is the one thing the reader must notice'),
  fill: fill.nullable().describe('Pale background, when the whole group is of one kind. The boxes inside then need no fill'),
}

export const add_section = define({
  description:
    'Add another figure with its own structure to a diagram that already has content, e.g. a flowchart next to a venn diagram. Then pass its id as "group" when adding boxes, circles or groups to it. Arrows may connect boxes of different sections.',
  input: z.object({
    id: z.string().regex(/^[\w-]{1,40}$/),
    label: label.describe('Title of the figure'),
    template: z.enum(Object.keys(templates) as [string, ...string[]]),
    side: z.enum(['right', 'below']).optional().describe('Only if the user said where to put it'),
  }),
  run(doc, { side, ...input }, ctx) {
    requireNew(doc, input.id)
    if (side) ctx.beside(input.id, side)
    return putGroup(doc, input)
  },
})

export const add_group = define({
  description:
    'Add a boundary such as a region, VPC or cluster. Boxes join it through their "group" field; groups nest through "parent". Only for templates without zones. In the venn template each group is one separate figure, and only add_set takes "group". Inside a section, set "parent" to the section.',
  input: z.object({
    id,
    label,
    note: note.optional().describe('Venn template only. One plain sentence under the title, at most 30 characters'),
    icon: icon.optional(),
    parent: id.optional(),
    ...groupLook,
  }),
  run(doc, input) {
    requireNew(doc, input.id)
    const parent = input.parent ? groupOf(doc, input.parent) : undefined
    const key = sectionOfGroup(doc, input.parent)
    const { zones, id: name } = templateIn(doc, key)
    if (drawsSets(doc, key) && parent && !parent.template) throw new CommandError('Figures of a Venn diagram cannot nest')
    if (!drawsSets(doc, key) && input.note) throw new CommandError('"note" on a group is only for the venn template')
    if (zones.length) throw new CommandError(`Template "${name}" already has zones. Use "zone" on boxes instead of groups.`)
    return putGroup(doc, patched({ id: input.id, label: input.label } as Group, input))
  },
})

export const update_group = define({
  description:
    'Rename a group or section, change its icon or how it stands out, or fold it. A folded group shows as one small card with its name, and its arrows merge. The user unfolds it with one click. Pass null to clear the icon.',
  input: z.object({ id, label: label.optional(), note: note.nullish(), icon: icon.nullish(), folded: z.boolean().optional(), ...groupLook }),
  run(doc, { id: groupId, ...fields }, ctx) {
    const key = sectionOfGroup(doc, groupId)
    if (fields.folded && key !== groupId && templateIn(doc, key).flow === 'sequence') throw new CommandError('A group inside a sequence cannot fold. Fold the whole section instead.')
    if (fields.note && !drawsSets(doc, key)) throw new CommandError('"note" on a group is only for the venn template')
    if (fields.note !== undefined) ctx.rewire(key)
    return putGroup(doc, patched(groupOf(doc, groupId), fields))
  },
})

export const set_zone = define({
  description: 'Move, resize, rename, style or hide a zone. null goes back to the default.',
  input: z.object({
    id: z.string().regex(/^[\w-]{1,80}$/),
    title: label.nullish(),
    box: z.object({ x: coord, y: coord, w: size, h: size }).optional(),
    hidden: z.boolean().optional(),
    ...nullable(shapeLook),
  }),
  run(doc, { id: frame, box, ...fields }) {
    const { section, zone } = zoneAt(frame)
    if (!templateIn(doc, section).zones.some((z) => z.id === zone)) throw new CommandError(`Zone "${frame}" does not exist`)
    const zones = { ...doc.zones }
    const nodes = { ...doc.nodes }
    if (box || fields.hidden) {
      // Zones size themselves to match each other, so pin them all where they are to keep the rest still while one moves.
      for (const [other, now] of zoneBoxes(doc)) if (zoneAt(other).section === section) zones[other] = { ...zones[other], id: other, ...now }
      for (const n of Object.values(nodes)) if (n.zone === zone && sectionOf(doc, n) === section) nodes[n.id] = { ...n, pinned: true }
    }
    zones[frame] = patched({ ...zones[frame], id: frame, ...box }, fitting('shape', fields))
    return { ...doc, nodes, zones }
  },
})
