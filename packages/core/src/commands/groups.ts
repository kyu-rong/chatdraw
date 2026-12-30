import { z } from 'zod'
import { zoneBoxes } from '../geometry/boxes.ts'
import { type Doc, type Group } from '../model/model.ts'
import { sectionOf, sectionOfGroup, templateIn, zoneAt } from '../model/sections.ts'
import { templates } from '../model/templates.ts'
import { CommandError, define, drawsSets, fitting, groupOf, homeOf, nodeOf, patched, putGroup, requireNew } from './define.ts'
import { coord, fill, icon, id, label, line, note, nullable, shapeLook, size, stroke } from './fields.ts'

const groupLook = {
  stroke: stroke.nullable().describe('Color of the border. Leave it out unless the user asks for a color'),
  line: line
    .nullable()
    .describe(
      'Border that tells kinds of boundaries apart: solid for a network such as a VPC, dashed for a place such as a region or an availability zone. Leave it out for a subnet, a team or a plain grouping',
    ),
  emphasis: z.boolean().optional().describe('Use when the whole group is the one thing the reader must notice'),
  fill: fill.nullable().describe('Pale background, when the whole group is of one kind. The boxes inside then need no fill'),
}

const groupNote = note.describe('Small text under the title, at most 30 characters: the address range of a network ("10.0.0.0/16"), or in the venn template one plain sentence')
const groupBox = z.object({ x: coord, y: coord, w: size, h: size }).describe('Exact place and size of the area. Only when the user asks for one, because a boundary fits what is inside')

export const add_section = define({
  description:
    'Add another figure with its own structure to a diagram that already has content, e.g. a flowchart next to a venn diagram. Then pass its id as "group" when adding boxes, circles or groups to it. Arrows may connect boxes of different sections.',
  input: z.object({
    id: z.string().regex(/^[\w-]{1,40}$/),
    label: label.describe('Title of the figure'),
    template: z.enum(Object.keys(templates) as [string, ...string[]]),
    side: z.enum(['right', 'below']).optional().describe('Only if the user said where to put it. Otherwise it goes where the whole drawing stays largest on screen'),
  }),
  run(doc, { side, ...input }, ctx) {
    requireNew(doc, input.id)
    if (side) ctx.beside(input.id, side)
    return putGroup(doc, input)
  },
})

function outline(doc: Doc, input: { id: string; label: string; around: string[]; parent?: string | undefined; box?: unknown }): Doc {
  if (input.parent || input.box) throw new CommandError('An outline follows its boxes. Leave out "parent" and "box"')
  const nodes = input.around.map((n) => nodeOf(doc, n))
  const key = sectionOf(doc, nodes[0]!)
  if (nodes.some((n) => sectionOf(doc, n) !== key)) throw new CommandError('The boxes in "around" must be in the same section')
  const { flow, zones, id } = templateIn(doc, key)
  if (zones.length || !['free', 'layers'].includes(flow)) throw new CommandError(`The "${id}" template has no outlines. Leave out "around"`)
  if (new Set(nodes.map((n) => n.group)).size < 2) throw new CommandError('The boxes in "around" are all in the same place. Put them into a normal group instead, with "group" on each box')
  return putGroup(doc, patched({ id: input.id, label: input.label } as Group, { ...fitting('outline', input), ...(key && { parent: key }) }))
}

export const add_group = define({
  description:
    'Add a boundary such as a region, VPC or cluster. Boxes join it through their "group" field; groups nest through "parent". Only for templates without zones. In the venn template each group is one separate figure, and only add_set takes "group". Inside a section, set "parent" to the section.',
  input: z.object({
    id,
    label,
    note: groupNote.optional(),
    icon: icon.optional().describe('"globe" for a public part of a network and "lock" for a private one, or the logo of the cloud'),
    parent: id.optional(),
    box: groupBox.optional(),
    around: z
      .array(id)
      .min(2)
      .optional()
      .describe(
        'Leave it out unless the user asked to show that boxes in different groups are one thing. Then: the ids of those boxes, added before. Draws an outline around them, and they stay in their own groups. Without "parent"',
      ),
    ...groupLook,
  }),
  run(doc, input) {
    requireNew(doc, input.id)
    if (input.around) return outline(doc, { ...input, around: [...new Set(input.around)] })
    const parent = input.parent ? homeOf(doc, input.parent) : undefined
    const key = sectionOfGroup(doc, input.parent)
    const { zones, id: name } = templateIn(doc, key)
    if (drawsSets(doc, key) && parent && !parent.template) throw new CommandError('Figures of a Venn diagram cannot nest')
    if (drawsSets(doc, key) && input.box) throw new CommandError('Figures of a Venn diagram are placed by the engine. Leave out "box"')
    if (zones.length) throw new CommandError(`Template "${name}" already has zones. Use "zone" on boxes instead of groups.`)
    return putGroup(doc, patched({ id: input.id, label: input.label } as Group, input))
  },
})

export const update_group = define({
  description:
    'Rename a group or section, change its icon, its border or how it stands out, put it inside another group with "parent" (null takes it out), or fold it. A folded group shows as one small card with its name, and its arrows merge. The user unfolds it with one click. Pass null to clear the icon.',
  input: z.object({ id, label: label.optional(), note: groupNote.nullish(), icon: icon.nullish(), folded: z.boolean().optional(), parent: id.nullish(), box: groupBox.nullish(), ...groupLook }),
  run(doc, { id: groupId, ...fields }, ctx) {
    const key = sectionOfGroup(doc, groupId)
    if (groupOf(doc, groupId).around && (fields.folded || fields.parent !== undefined || fields.box))
      throw new CommandError(`"${groupId}" is only an outline around boxes. It cannot fold, move or go into a group`)
    if (fields.folded && key !== groupId && templateIn(doc, key).flow === 'sequence') throw new CommandError('A group inside a sequence cannot fold. Fold the whole section instead.')
    if (fields.parent !== undefined) {
      if (key === groupId || drawsSets(doc, key)) throw new CommandError('A section or a figure of a Venn diagram cannot go inside a group')
      for (let g = fields.parent ?? undefined; g; g = homeOf(doc, g).parent) if (g === groupId) throw new CommandError(`"${groupId}" cannot go inside itself`)
      if (sectionOfGroup(doc, fields.parent ?? undefined) !== key) throw new CommandError(`"${groupId}" has to stay in its section`)
    }
    if (fields.box && (key === groupId || drawsSets(doc, key))) throw new CommandError('The size of a section or a figure of a Venn diagram follows from what is inside')
    if (fields.note !== undefined || fields.parent !== undefined) ctx.rewire(key)
    const group = groupOf(doc, groupId)
    return putGroup(doc, patched(group, group.around ? fitting('outline', fields) : fields))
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
