import { z } from 'zod'
import { boxOf, sizeOf } from '../geometry/geometry.ts'
import { besideOf } from '../layout/index.ts'
import { makeRoom } from '../layout/spacing.ts'
import { partsOf, putCast } from '../model/cast.ts'
import { kindOf, linkSchema, scales, shapes, stacked, type Doc, type Node } from '../model/model.ts'
import { scalesFor, sectionOf, sectionOfGroup, templateIn, zoneKey, type SectionKey } from '../model/sections.ts'
import { CommandError, define, drawsSets, fitting, homeOf, nodeOf, patched, putNode, requireNew, type Context } from './define.ts'
import { coord, fontSize, icon, id, label, note, nullable, shapeLook, size } from './fields.ts'

const people = z.array(z.string().trim().max(40)).max(4)
/** Shapes drawn by a person may have no name, and borderless text may be long. */
const anyLabel = z.string().trim().max(5000)
const checkLabel = (text: string | undefined, kind: string | undefined) => {
  if (kind !== 'text' && (text?.length ?? 0) > 80) throw new CommandError('A label has at most 80 characters')
}
const shape = z.enum(shapes)
const boxShape = shape.describe('In a flowchart pill is a start or end, diamond a decision and rect a step (default). Elsewhere leave it out, unless the user asks for a shape. text has no border')
const columns = z.array(z.string().trim().min(1).max(80)).min(1).max(60).describe('Erd template only. One line per column: name, type, then PK, FK or UK if it is one, e.g. "user_id bigint FK"')
const members = z.array(id).max(3).optional().describe('Venn template only. Every circle this item belongs to')
const nodeLook = { ...shapeLook, size: fontSize.describe('Font size of a shape "text"') }
const boxScale = z
  .enum(['normal', ...scales])
  .optional()
  .describe(
    'How large the box is. large: half as big again, with larger text. wide: a bar as long as the row of boxes connected to it, such as a layer that several boxes feed or stand on. Not in sequence, erd or venn',
  )

/** An exact place, for when the engine should not decide */
const place = {
  x: coord.optional().describe('Left edge. Only when the user asks for an exact place, together with y'),
  y: coord.optional(),
  w: size.optional().describe('Only when the user asks for an exact size'),
  h: size.optional(),
  angle: z.number().finite().optional().describe('Clockwise rotation in degrees'),
}
const overridePinned = z.boolean().optional().describe('Set true only if the user explicitly asked to move this pinned box')

/** The AI has to name everyone, or a person could look different in the next picture. */
const putPeople = (doc: Doc, node: Node, { actor }: Context): Doc => {
  const count = partsOf(node.icon)?.looks.length
  if (actor.kind === 'agent' && count && (node.people?.length !== count || node.people.some((name) => !name)))
    throw new CommandError(
      `"${node.icon!.replace(/(-\d)+$/, '')}" in "${node.id}" shows ${count === 1 ? 'one person' : `${count} people`}. Give ${count} in "people", in the order listed for the action`,
    )
  return putCast(doc, node)
}
const checkZone = (doc: Doc, zone: string | undefined, key: SectionKey) => {
  const { zones, id: name } = templateIn(doc, key)
  if (zones.length === 0 || zones.some((z) => z.id === zone)) return
  throw new CommandError(`Template "${name}" needs a zone, one of: ${zones.map((z) => z.id).join(', ')}`)
}
/** Sets how large a box is, once the layout is done. */
const putScale = (doc: Doc, nodeId: string, scale: z.infer<typeof boxScale>, ctx: Context) => {
  if (!scale) return
  const node = doc.nodes[nodeId]!
  const key = sectionOf(doc, node)
  const allowed = scalesFor(doc, node)
  if (scale !== 'normal' && !allowed.includes(scale))
    throw new CommandError(allowed.length ? `"${scale}" does not work in the "${templateIn(doc, key).id}" template. Use "large"` : `"scale" does not work in the "${templateIn(doc, key).id}" template`)
  ctx.resize(nodeId, scale === 'normal' ? undefined : scale)
  ctx.rewire(key)
}
const checkSets = (doc: Doc, ids: string[] | undefined, key: SectionKey) => {
  if (!ids && !drawsSets(doc, key)) return
  const sets = Object.values(doc.nodes)
    .filter((n) => n.set)
    .map((n) => n.id)
  if (ids && new Set(ids.map((v) => doc.nodes[v]?.group)).size > 1) throw new CommandError('Circles in "in" must belong to the same group')
  if (!ids || ids.some((v) => !sets.includes(v))) throw new CommandError(`Every item needs "in" with the circles it belongs to. Circles: ${sets.join(', ') || '(none, use add_set first)'}`)
}
const checkPinned = (node: Node, override: boolean | undefined, { actor }: Context) => {
  if (node.pinned && actor.kind === 'agent' && !override) throw new CommandError(`"${node.id}" was positioned by the user. Leave it unless they asked to move it.`)
}
/** The shape at an exact place, where it stays */
function placed(node: Node, { x = node.x, y = node.y, w, h, angle = node.angle ?? 0 }: { [K in 'x' | 'y' | 'w' | 'h' | 'angle']?: number | undefined }): Node {
  const { angle: _was, ...rest } = node
  const turned = ((angle % 360) + 360) % 360
  const next = { ...rest, x, y, pinned: true, ...(turned && { angle: turned }) }
  if (node.shape !== 'text') return patched(next, { w, h })
  // For text, a new height changes the font size and a new width alone changes where lines break.
  const now = sizeOf(node)
  const k = (h ?? now.h) / now.h
  if (k === 1) return w === undefined || w === now.w ? next : { ...next, w }
  const size = Math.min(400, Math.max(6, Math.round((node.size ?? 20) * k * 10) / 10))
  return { ...next, size, ...(node.w && { w: Math.round(node.w * k) }) }
}

export const add_node = define({
  description: 'Add a box or another shape. Without x and y the engine decides the position from zone and connections.',
  input: z.object({
    id,
    label: anyLabel.describe('Name only, 1-3 words, e.g. "ElastiCache"'),
    note: note.optional().describe('Role or detail shown smaller under the name, e.g. "CDN cache"'),
    zone: z.string().optional().describe('Zone id of the current template. Omit when the template has no zones.'),
    group: id.optional().describe('Innermost group or section that contains this box'),
    icon: icon
      .optional()
      .describe(
        'Product ("redis", "aws ecs", or "stripe logo" when its name is also an everyday word), Lucide icon name ("user", "credit-card"), an id from search_icons, or a picture of people such as "people:meet"',
      ),
    people: people.optional().describe('Only with a "people:" icon. The name of each person in the picture, in the order listed for the action, written the same way in every box'),
    emphasis: z.boolean().optional().describe('Use for the one thing the reader must notice'),
    scale: boxScale,
    shape: boxShape.optional(),
    columns: columns.optional(),
    in: members,
    cell: z
      .object({ col: z.int().min(-50).max(50), row: z.int().min(-50).max(50) })
      .optional()
      .describe(
        'Rough grid cell. Free template only. A screen shows 4 columns and 5 rows at a readable size, so do not go past the fourth column: go on in the rows below, or put the boxes of a group under each other',
      ),
    set: z.enum(['top', 'bottom']).optional().describe('Only to copy a circle of a Venn diagram. For a new one use add_set'),
    link: linkSchema.optional(),
    ...place,
    ...nodeLook,
  }),
  run(doc, { cell, scale, x, y, ...input }, ctx) {
    requireNew(doc, input.id)
    checkLabel(input.label, input.shape)
    if ((x === undefined) !== (y === undefined)) throw new CommandError('Give both x and y, or neither')
    if (input.group) homeOf(doc, input.group)
    const key = sectionOfGroup(doc, input.group)
    if (x !== undefined && y !== undefined) {
      if (input.zone) checkZone(doc, input.zone, key)
      // In a Venn diagram, circles drawn by hand are see-through and sit below the text as well.
      if (drawsSets(doc, key) && input.shape === 'ellipse' && !input.set) input = { ...input, set: 'top', fill: input.fill === 'none' ? undefined : input.fill }
      // Even in a diagram that has been reordered, a new shape goes on top.
      const z = Math.max(0, ...Object.values(doc.nodes).map((n) => n.z ?? 0))
      // A copy comes with the size that its scale already gave it.
      const sized = (input.w !== undefined || ctx.actor.kind === 'human') && scale !== 'normal' ? scale : undefined
      const next = putPeople(
        doc,
        patched({ id: input.id, label: input.label, x, y, pinned: true } as Node, {
          ...fitting(kindOf(input), input),
          scale: sized,
          z: input.set ? -1 : z || undefined,
          ...(input.shape === 'text' && { h: undefined }),
        }),
        ctx,
      )
      if (!sized) putScale(next, input.id, scale, ctx)
      return next
    }
    if (input.set) throw new CommandError('Use add_set to add a circle')
    checkSets(doc, input.in, key)
    if (!input.in) checkZone(doc, input.zone, key)
    ctx.arrange(input.id, cell)
    const figure = input.in && doc.nodes[input.in[0]!]!.group
    if (input.in)
      return putNode(doc, {
        id: input.id,
        label: input.label,
        x: 0,
        y: 0,
        ...(figure && { group: figure }),
        shape: 'text',
        size: 14,
        in: [...new Set(input.in)],
        ...(input.emphasis && { emphasis: true }),
      })
    // Drawing again in a zone whose contents were all removed brings the zone back to its initial state.
    const frame = zoneKey(key, input.zone ?? '')
    if (doc.zones[frame]?.hidden && !Object.values(doc.nodes).some((n) => n.zone === input.zone && sectionOf(doc, n) === key)) {
      const { [frame]: _gone, ...zones } = doc.zones
      doc = { ...doc, zones }
    }
    const next = putPeople(doc, patched({ id: input.id, label: input.label, x: 0, y: 0 } as Node, fitting(kindOf(input), input)), ctx)
    putScale(next, input.id, scale, ctx)
    return next
  },
})

export const add_set = define({
  description: 'Add a circle to a Venn diagram, 3 at most in each group. Add circles before the items inside them. Only for the venn template.',
  input: z.object({ id, label: label.describe('Name of the circle, 1-3 words'), group: id.optional().describe('The figure or venn section this circle belongs to') }),
  run(doc, input, ctx) {
    requireNew(doc, input.id)
    if (input.group) homeOf(doc, input.group)
    if (!drawsSets(doc, sectionOfGroup(doc, input.group))) throw new CommandError('Circles are only for the venn template')
    if (Object.values(doc.nodes).filter((n) => n.set && n.group === input.group).length >= 3)
      throw new CommandError('One Venn diagram has at most 3 circles. Put another one in its own group (add_group).')
    ctx.arrange(input.id)
    return putNode(doc, { ...input, x: 0, y: 0, shape: 'ellipse', set: 'top', z: -1 })
  },
})

export const update_node = define({
  description: 'Change, move, resize or style a box or another shape. Pass null to clear a field or to go back to the look of the theme.',
  input: z.object({
    id,
    label: anyLabel.optional(),
    note: note.nullish(),
    zone: z.string().optional(),
    group: id.nullish(),
    icon: icon.nullish(),
    people: people.nullish(),
    emphasis: z.boolean().optional(),
    scale: boxScale,
    shape: boxShape.nullish(),
    columns: columns.nullish(),
    in: members,
    link: linkSchema.nullish(),
    ...place,
    overridePinned,
    ...nullable(nodeLook),
  }),
  run(doc, { id: nodeId, scale, x, y, w, h, angle, overridePinned, ...fields }, ctx) {
    const node = nodeOf(doc, nodeId)
    checkLabel(fields.label, node.shape)
    if (fields.group) homeOf(doc, fields.group)
    const was = sectionOf(doc, node)
    const key = fields.group === undefined ? was : sectionOfGroup(doc, fields.group ?? undefined)
    if (fields.in) {
      checkSets(doc, fields.in, key)
      if (node.set) throw new CommandError(`"${nodeId}" is a circle, not an item`)
      ctx.arrange(nodeId)
    }
    // A table is always a rectangle.
    if (node.columns) fields.shape = undefined
    // A person changes the shape in place.
    if (fields.shape && fields.shape !== (node.shape ?? 'rect') && ctx.actor.kind === 'agent') ctx.arrange(nodeId)
    if (fields.zone !== undefined) {
      checkZone(doc, fields.zone, key)
      if (fields.zone !== node.zone) ctx.arrange(nodeId)
    }
    // When moved to another section, drop a zone that does not exist there.
    const strange = key !== was && !fields.zone && !templateIn(doc, key).zones.some((z) => z.id === node.zone)
    if (strange && ctx.actor.kind === 'agent') checkZone(doc, undefined, key)
    if (fields.group !== undefined && (fields.group ?? undefined) !== node.group) ctx.arrange(nodeId)
    if (fields.label !== undefined || fields.note !== undefined || fields.icon !== undefined || fields.columns !== undefined) ctx.rewrite(nodeId)
    const changed = patched(node, fitting(kindOf(node), strange ? { ...fields, zone: null } : fields))
    const recast = fields.icon !== undefined || fields.people !== undefined ? putPeople(doc, changed, ctx) : doc
    const next = recast === doc ? changed : recast.nodes[nodeId]!
    // An item in a Venn diagram has to grow from its center to stay centered in its circle.
    let put = putNode(recast, node.in && next.label !== node.label ? { ...next, x: node.x + (sizeOf(node).w - sizeOf(next).w) / 2 } : next)
    putScale(put, nodeId, scale, ctx)
    if (node.columns && next.columns) put = makeRoom(put, node)
    if ([x, y, w, h, angle].every((v) => v === undefined)) return put
    checkPinned(node, overridePinned, ctx)
    return putNode(put, placed(put.nodes[nodeId]!, { x, y, w, h, angle }))
  },
})

export const reorder = define({
  description: 'Move shapes in front of or behind others.',
  input: z.object({ ids: z.array(id).min(1).max(5000), to: z.enum(['front', 'back', 'up', 'down']) }),
  run(doc, { ids, to }) {
    const chosen = new Set(ids)
    const order = stacked(doc)
    const mine = order.filter((n) => chosen.has(n.id))
    if (!mine.length) return doc
    const rest = order.filter((n) => !chosen.has(n.id))
    let at = to === 'front' ? rest.length : 0
    if (to === 'up' || to === 'down') {
      // Swapping places with a shape that does not overlap changes nothing visible, so jump over the next shape that really overlaps.
      const touches = (n: Node) =>
        mine.some((m) => {
          const [a, b] = [boxOf(m), boxOf(n)]
          return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
        })
      const place = (n: Node) => order.indexOf(n)
      const next = to === 'up' ? rest.find((n) => place(n) > place(mine[0]!) && touches(n)) : rest.findLast((n) => place(n) < place(mine.at(-1)!) && touches(n))
      if (!next) return doc
      at = rest.indexOf(next) + (to === 'up' ? 1 : 0)
    }
    const nodes = { ...doc.nodes }
    rest.toSpliced(at, 0, ...mine).forEach((n, z) => {
      if ((n.z ?? 0) !== z) nodes[n.id] = { ...n, z }
    })
    return { ...doc, nodes }
  },
})

export const place_beside = define({
  description: 'Put a box next to another one. Only when the user asked for that placement.',
  input: z.object({
    id,
    anchor: id,
    side: z.enum(['left', 'right', 'above', 'below']),
    overridePinned,
  }),
  run(doc, { id: nodeId, anchor, side, overridePinned }, ctx) {
    const node = nodeOf(doc, nodeId)
    nodeOf(doc, anchor)
    if (nodeId === anchor) throw new CommandError('A box cannot be placed beside itself')
    checkPinned(node, overridePinned, ctx)
    return putNode(doc, { ...node, ...besideOf(doc, nodeId, anchor, side), pinned: true })
  },
})
