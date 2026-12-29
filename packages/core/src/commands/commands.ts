import { z } from 'zod'
import { endOf, zoneBoxes } from '../geometry/boxes.ts'
import { boxOf, sizeOf } from '../geometry/geometry.ts'
import { messagesWith } from '../geometry/messages.ts'
import { arrange, besideOf, type Cell, type Chosen, type Request } from '../layout/index.ts'
import { makeRoom } from '../layout/spacing.ts'
import { langs } from '../model/locale.ts'
import { partsOf, putCast } from '../model/cast.ts'
import {
  dropDanglingEdges,
  emptyDoc,
  kindOf,
  linkSchema,
  lookKeys,
  lookSchema,
  scales,
  shapes,
  sidesOf,
  stacked,
  type Actor,
  type Doc,
  type Edge,
  type Group,
  type Node,
  type Scale,
} from '../model/model.ts'
import { linkable, scalesFor, sectionOf, sectionOfEnd, sectionOfGroup, sectionsOf, templateIn, zoneAt, zoneKey, type SectionKey } from '../model/sections.ts'
import { templateOf, templates } from '../model/templates.ts'
import { themes } from '../model/themes.ts'

/** An invalid request that the user or the AI can fix. The AI reads the message, so word it so that it can correct itself. */
export class CommandError extends Error {}

interface Context {
  actor: Actor
  /** Collects the nodes that need a position, then places them all at once when the batch ends. */
  arrange(id: string, cell?: Cell): void
  /** The text changed, so the width of the box has to be decided again. */
  rewrite(id: string): void
  /** The box becomes larger, or goes back to the usual size. */
  resize(id: string, scale: Scale | undefined): void
  /** Asks for the section to be laid out again along its flow, even when the AI only changed connections. */
  rewire(section: SectionKey): void
  /** Lays the section out again even where a person placed things. */
  tidy(section: SectionKey): void
  /** Which side to put a new section on */
  beside(id: string, side: 'right' | 'below'): void
}

/**
 * Everything that can be done to a diagram. People and the AI use the same commands, and `web/test/controls.test.ts` names the control on screen for each of them.
 * Only defaults look at who asks: a change by the AI lays its section out again, and it may not undo what a person decided.
 */
interface CommandSpec<S extends z.ZodObject> {
  description: string
  input: S
  run(doc: Doc, input: z.infer<S>, ctx: Context): Doc
}

const define = <S extends z.ZodObject>(spec: CommandSpec<S>) => spec

const id = z
  .string()
  .regex(/^[\w-]{1,64}$/)
  .refine((v) => v !== '__proto__', 'reserved id')
const label = z.string().trim().min(1).max(80)
const note = z.string().trim().min(1).max(80)
/** The AI may give just a name. The server turns it into an id before running the command, so the diagram only ever holds ids. */
const icon = z.string().trim().min(1).max(120)
const people = z.array(z.string().trim().max(40)).max(4)
const isIconId = (v: string) => /^[a-z0-9-]+:[\p{L}\p{M}\p{N}-]+$/u.test(v)
const coord = z.number().finite().min(-1e6).max(1e6)
const size = z.number().finite().min(8).max(20000)
/** Shapes drawn by a person may have no name, and borderless text may be long. */
const anyLabel = z.string().trim().max(5000)
const checkLabel = (text: string | undefined, kind: string | undefined) => {
  if (kind !== 'text' && (text?.length ?? 0) > 80) throw new CommandError('A label has at most 80 characters')
}
const shape = z.enum(shapes)
const boxShape = shape.describe('In a flowchart pill is a start or end, diamond a decision and rect a step (default). Elsewhere leave it out, unless the user asks for a shape. text has no border')
const columns = z.array(z.string().trim().min(1).max(80)).min(1).max(60).describe('Erd template only. One line per column: name, type, then PK, FK or UK if it is one, e.g. "user_id bigint FK"')
const relation = lookSchema.shape.relation.optional().describe('Between two tables only. "from" is the first side: users to orders is 1:N. Default 1:N')
const members = z.array(id).max(3).optional().describe('Venn template only. Every circle this item belongs to')
const { stroke, fill, weight, line, rough, corners, opacity, size: fontSize, heads } = lookSchema.partial().shape
const colors = 'blue, green, yellow or red, which follow the theme. Write a hex color only when the user names that exact color'
const shapeLook = {
  stroke: stroke.describe(`Color of the border or the text: ${colors}`),
  fill: fill.describe(`Pale background that tells kinds of boxes apart: ${colors}. none is see-through`),
  weight,
  line,
  rough,
  corners,
  opacity,
}
const nodeLook = { ...shapeLook, size: fontSize.describe('Font size of a shape "text"') }
const edgeLook = { stroke: shapeLook.stroke, weight, line, rough, heads, opacity }
const groupLook = {
  emphasis: z.boolean().optional().describe('Use when the whole group is the one thing the reader must notice'),
  fill: fill.nullable().describe('Pale background, when the whole group is of one kind. The boxes inside then need no fill'),
}
const boxScale = z
  .enum(['normal', ...scales])
  .optional()
  .describe(
    'How large the box is. large: half as big again, with larger text. wide: a bar as long as the row of boxes connected to it, such as a layer that several boxes feed or stand on. Not in sequence, erd or venn',
  )
type Nullable<T extends z.ZodRawShape> = { [K in keyof T]: z.ZodNullable<T[K]> }
const nullable = <T extends z.ZodRawShape>(fields: T) => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, (v as z.ZodType).nullable()])) as unknown as Nullable<T>
/** Drops styling that does not apply to the target. */
const fitting = <T extends object>(kind: keyof typeof lookKeys, fields: T): T =>
  Object.fromEntries(Object.entries(fields).filter(([key]) => !(key in lookSchema.shape) || (lookKeys[kind] as string[]).includes(key))) as T

/** An exact place, for when the engine should not decide */
const place = {
  x: coord.optional().describe('Left edge. Only when the user asks for an exact place, together with y'),
  y: coord.optional(),
  w: size.optional().describe('Only when the user asks for an exact size'),
  h: size.optional(),
  angle: z.number().finite().optional().describe('Clockwise rotation in degrees'),
}
const overridePinned = z.boolean().optional().describe('Set true only if the user explicitly asked to move this pinned box')

const side = z.enum(['l', 'r', 't', 'b'])
export const routeSchema = z.object({ from: side, to: side, via: z.array(coord).max(40) })
export const sidesSchema = z.object({ from: side.optional(), to: side.optional() })
export const labelAtSchema = z.object({ t: z.number().min(0).max(1), dx: coord, dy: coord })

const nodeOf = (doc: Doc, nodeId: string): Node => {
  const node = Object.hasOwn(doc.nodes, nodeId) ? doc.nodes[nodeId] : undefined
  if (!node) throw new CommandError(`Node "${nodeId}" does not exist. Existing: ${Object.keys(doc.nodes).join(', ') || '(none)'}`)
  return node
}
const edgeOf = (doc: Doc, edgeId: string): Edge => {
  const edge = Object.hasOwn(doc.edges, edgeId) ? doc.edges[edgeId] : undefined
  if (!edge) throw new CommandError(`Edge "${edgeId}" does not exist. Existing: ${Object.keys(doc.edges).join(', ') || '(none)'}`)
  return edge
}
const groupOf = (doc: Doc, groupId: string): Group => {
  const group = Object.hasOwn(doc.groups, groupId) ? doc.groups[groupId] : undefined
  if (!group) throw new CommandError(`Group "${groupId}" does not exist. Existing: ${Object.keys(doc.groups).join(', ') || '(none)'}`)
  return group
}
const putGroup = (doc: Doc, group: Group): Doc => ({ ...doc, groups: { ...doc.groups, [group.id]: group } })
const putNode = (doc: Doc, node: Node): Doc => ({ ...doc, nodes: { ...doc.nodes, [node.id]: node } })
/** The AI has to name everyone, or a person could look different in the next picture. */
const putPeople = (doc: Doc, node: Node, { actor }: Context): Doc => {
  const count = partsOf(node.icon)?.looks.length
  if (actor.kind === 'agent' && count && (node.people?.length !== count || node.people.some((name) => !name)))
    throw new CommandError(
      `"${node.icon!.replace(/(-\d)+$/, '')}" in "${node.id}" shows ${count === 1 ? 'one person' : `${count} people`}. Give ${count} in "people", in the order listed for the action`,
    )
  return putCast(doc, node)
}
const putEdge = (doc: Doc, edge: Edge): Doc => ({ ...doc, edges: { ...doc.edges, [edge.id]: edge } })
const requireNew = (doc: Doc, newId: string) => {
  if (Object.hasOwn(doc.nodes, newId) || Object.hasOwn(doc.edges, newId) || Object.hasOwn(doc.groups, newId)) throw new CommandError(`"${newId}" is already used`)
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
const drawsSets = (doc: Doc, key: SectionKey) => templateIn(doc, key).flow === 'sets'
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
const tablesAt = (doc: Doc, { from, to }: { from: string; to: string }) => Boolean(doc.nodes[from]?.columns && doc.nodes[to]?.columns)
/** undefined means "leave as is", null means "clear" */
const patched = <T extends object>(target: T, fields: Record<string, unknown>): T => {
  const next = { ...target } as Record<string, unknown>
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue
    if (value === null || value === false) delete next[key]
    else next[key] = value
  }
  return next as T
}

const after = id.nullish().describe('Sequence template only. Id of the message this one comes right after; null for the very first. Omit to put it last')
/** An arrow can end at a box or at a whole group, but not at something that contains its other end. */
function checkEnds(doc: Doc, { from, to }: { from: string; to: string }) {
  for (const [end, other] of [
    [from, to],
    [to, from],
  ] as const) {
    if (!doc.groups[end]) {
      nodeOf(doc, end)
      continue
    }
    if (doc.groups[end].template) throw new CommandError(`"${end}" is a section. Connect a box or a group inside it.`)
    if (!linkable(doc, end)) throw new CommandError(`Arrows cannot connect to a group in the "${templateIn(doc, sectionOfGroup(doc, end)).id}" template`)
    for (let g: string | undefined = doc.nodes[other] ? doc.nodes[other].group : other; g; g = doc.groups[g]?.parent)
      if (g === end) throw new CommandError(`"${other}" is ${other === end ? 'the same group' : `inside "${end}"`}. Connect it to something outside.`)
  }
}
/** Checks both ends and, for a message in a sequence, decides its order. Without prev it goes last. */
function stepFor(doc: Doc, edge: { id?: string; from: string; to: string }, prev: string | null | undefined): number | undefined {
  checkEnds(doc, edge)
  const messages = messagesWith(doc, edge)
    ?.map((m) => m.edge)
    .filter((e) => e.id !== edge.id)
  if (!messages) {
    if (edge.from === edge.to && !tablesAt(doc, edge)) throw new CommandError('Self connections are only for the sequence and erd templates')
    if (prev !== undefined) throw new CommandError('"after" is only for messages of the sequence template')
    return undefined
  }
  const at = prev === undefined ? messages.length - 1 : prev === null ? -1 : messages.findIndex((e) => e.id === prev)
  if (prev && at < 0) throw new CommandError(`Message "${prev}" does not exist in this sequence. Existing: ${messages.map((e) => e.id).join(', ') || '(none)'}`)
  const [low, high] = [messages[at]?.step, messages[at + 1]?.step]
  return low === undefined ? (high === undefined ? 0 : high - 1) : high === undefined ? low + 1 : (low + high) / 2
}

export const commands = {
  add_node: define({
    description: 'Add a box or another shape. Without x and y the engine decides the position from zone and connections.',
    input: z.object({
      id,
      label: anyLabel.describe('Name only, 1-3 words, e.g. "ElastiCache"'),
      note: note.optional().describe('Role or detail shown smaller under the name, e.g. "CDN cache"'),
      zone: z.string().optional().describe('Zone id of the current template. Omit when the template has no zones.'),
      group: id.optional().describe('Innermost group or section that contains this box'),
      icon: icon.optional().describe('Product ("redis", "aws ecs") or Lucide icon name ("user", "credit-card"), an id from search_icons, or a picture of people such as "people:meet"'),
      people: people.optional().describe('Only with a "people:" icon. The name of each person in the picture, in the order listed for the action, written the same way in every box'),
      emphasis: z.boolean().optional().describe('Use for the one thing the reader must notice'),
      scale: boxScale,
      shape: boxShape.optional(),
      columns: columns.optional(),
      in: members,
      cell: z
        .object({ col: z.int().min(-50).max(50), row: z.int().min(-50).max(50) })
        .optional()
        .describe('Rough grid cell. Free template only.'),
      set: z.enum(['top', 'bottom']).optional().describe('Only to copy a circle of a Venn diagram. For a new one use add_set'),
      link: linkSchema.optional(),
      ...place,
      ...nodeLook,
    }),
    run(doc, { cell, scale, x, y, ...input }, ctx) {
      requireNew(doc, input.id)
      checkLabel(input.label, input.shape)
      if ((x === undefined) !== (y === undefined)) throw new CommandError('Give both x and y, or neither')
      if (input.group) groupOf(doc, input.group)
      const key = sectionOfGroup(doc, input.group)
      if (x !== undefined && y !== undefined) {
        if (input.zone) checkZone(doc, input.zone, key)
        // In a Venn diagram, circles drawn by hand are see-through and sit below the text as well.
        if (drawsSets(doc, key) && input.shape === 'ellipse' && !input.set) input = { ...input, set: 'top', fill: input.fill === 'none' ? undefined : input.fill }
        // Even in a diagram that has been reordered, a new shape goes on top.
        const z = Math.max(0, ...Object.values(doc.nodes).map((n) => n.z ?? 0))
        // A copy comes with the size that its scale already gave it.
        const sized = input.w !== undefined && scale !== 'normal' ? scale : undefined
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
  }),

  add_set: define({
    description: 'Add a circle to a Venn diagram, 3 at most in each group. Add circles before the items inside them. Only for the venn template.',
    input: z.object({ id, label: label.describe('Name of the circle, 1-3 words'), group: id.optional().describe('The figure or venn section this circle belongs to') }),
    run(doc, input, ctx) {
      requireNew(doc, input.id)
      if (input.group) groupOf(doc, input.group)
      if (!drawsSets(doc, sectionOfGroup(doc, input.group))) throw new CommandError('Circles are only for the venn template')
      if (Object.values(doc.nodes).filter((n) => n.set && n.group === input.group).length >= 3)
        throw new CommandError('One Venn diagram has at most 3 circles. Put another one in its own group (add_group).')
      ctx.arrange(input.id)
      return putNode(doc, { ...input, x: 0, y: 0, shape: 'ellipse', set: 'top', z: -1 })
    },
  }),

  update_node: define({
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
      if (fields.group) groupOf(doc, fields.group)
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
  }),

  reorder: define({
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
  }),

  set_zone: define({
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
  }),

  clear: define({
    description: 'Remove everything from the diagram.',
    input: z.object({}),
    run: (doc) => ({ ...doc, nodes: {}, edges: {}, groups: {}, zones: {} }),
  }),

  place_beside: define({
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
  }),

  tidy: define({
    description:
      'Lay out a figure again from its arrows and groups, also where a person placed things. Use this, not place_beside, when the user asks to rearrange, align or tidy up. It changes only positions: no box, word or arrow is added or removed.',
    input: z.object({ id: id.optional().describe('Id of a section. Omit to tidy the whole diagram') }),
    run(doc, { id: only }, ctx) {
      if (only && !groupOf(doc, only).template) throw new CommandError(`"${only}" is not a section. Omit "id" to tidy the whole diagram`)
      const keys = new Set<SectionKey>(only ? [only] : [undefined, ...sectionsOf(doc).map((g) => g.id)])
      for (const key of keys) ctx.tidy(key)
      const each = <T>(items: Record<string, T>, key: (item: T) => SectionKey, change: (item: T) => T) =>
        Object.fromEntries(Object.entries(items).map(([k, v]) => [k, keys.has(key(v)) ? change(v) : v]))
      return {
        ...doc,
        nodes: each(
          doc.nodes,
          (n) => sectionOf(doc, n),
          ({ pinned: _pinned, ...n }) => n,
        ),
        // A path or a zone frame set by hand fits only the old places.
        edges: each(
          doc.edges,
          (e) => sectionOfEnd(doc, e.from),
          ({ route: _route, sides: _sides, labelAt: _labelAt, ...e }) => e,
        ),
        zones: each(
          doc.zones,
          (z) => zoneAt(z.id).section,
          ({ x: _x, y: _y, w: _w, h: _h, ...z }) => z,
        ),
      }
    },
  }),

  connect: define({
    description: 'Draw an arrow. Each end is a box, or a group when the arrow is about all of it.',
    input: z.object({
      id: id.optional().describe('Defaults to "<from>-<to>"'),
      from: id,
      to: id,
      label: label.optional().describe('Short. Omit if both ends already make it obvious.'),
      relation,
      dashed: z.boolean().optional().describe('Asynchronous or optional relation'),
      emphasis: z.boolean().optional(),
      after,
    }),
    run(doc, { after: prev, ...input }, ctx) {
      const step = stepFor(doc, input, prev)
      const base = `${input.from}-${input.to}`
      // In a sequence, the same two participants exchange several messages.
      let edgeId = input.id ?? base
      for (let i = 2; !input.id && step !== undefined && Object.hasOwn(doc.edges, edgeId); i++) edgeId = `${base}-${i}`
      requireNew(doc, edgeId)
      ctx.rewire(sectionOfEnd(doc, input.from))
      return putEdge(doc, patched({ id: edgeId, from: input.from, to: input.to } as Edge, { ...input, id: edgeId, step, relation: tablesAt(doc, input) ? (input.relation ?? '1:N') : undefined }))
    },
  }),

  update_edge: define({
    description:
      'Change or style an arrow, or connect it to other boxes or groups with from and to. Pass null to clear the label, to go back to the look of the theme, or to let the engine place the path, sides or label again.',
    input: z.object({
      id,
      from: id.optional(),
      to: id.optional(),
      label: label.nullish(),
      relation: relation.nullable(),
      dashed: z.boolean().optional(),
      emphasis: z.boolean().optional(),
      after,
      sides: sidesSchema.nullish().describe('Which side of each end it attaches to: l, r, t or b. Only when the user asks'),
      route: routeSchema.nullish().describe('An exact path, only when the user asks. via holds the x and y of each bend by turns'),
      labelAt: labelAtSchema.nullish().describe('Place of the label: t from 0 to 1 along the path, then an offset'),
      ...nullable(edgeLook),
    }),
    run(doc, { id: edgeId, after: prev, route, sides, labelAt, ...input }, ctx) {
      const fields = fitting('edge', input)
      const was = edgeOf(doc, edgeId)
      // A path moved by hand no longer fits once the arrow connects to another shape.
      const moved = (fields.from ?? was.from) !== was.from || (fields.to ?? was.to) !== was.to
      const relation = tablesAt(doc, { ...was, ...fields } as Edge) ? (fields.relation ?? was.relation ?? '1:N') : null
      // An arrow that only turns around keeps the form that a person gave it.
      const turned = fields.from === was.to && fields.to === was.from
      const edgeEnd = (end: 'from' | 'to') => (fields[end] && fields[end] !== was[end] ? undefined : was.sides?.[end])
      const path = turned
        ? {
            route: was.route && { from: was.route.to, to: was.route.from, via: was.route.via.toReversed() },
            sides: sidesOf(was.sides?.to, was.sides?.from),
            labelAt: was.labelAt && { ...was.labelAt, t: 1 - was.labelAt.t },
          }
        : moved && { route: null, labelAt: null, sides: sidesOf(edgeEnd('from'), edgeEnd('to')) }
      const edge = patched(patched(was, { ...fields, relation, ...path }), { route, sides, labelAt })
      if (!fields.from && !fields.to && prev === undefined) {
        const key = sectionOfEnd(doc, was.from)
        // These two structures leave room for the label itself.
        if (fields.label !== undefined && (was.step !== undefined || templateIn(doc, key).flow === 'free')) ctx.rewire(key)
        return putEdge(doc, edge)
      }
      const step = stepFor(doc, edge, prev)
      ctx.rewire(sectionOfEnd(doc, edge.from))
      return putEdge(doc, patched(edge, { step: step === undefined ? null : prev === undefined ? (was.step ?? step) : step }))
    },
  }),

  add_section: define({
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
  }),

  add_group: define({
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
  }),

  update_group: define({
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
  }),

  remove: define({
    description: 'Remove a box (with its arrows), a single arrow, or a group.',
    input: z.object({
      id,
      contents: z.enum(['keep', 'remove']).optional().describe('What happens to the boxes in a group. By default a section or a venn figure takes them along and other groups leave them'),
    }),
    run(doc, { id: target, contents }, ctx) {
      if (Object.hasOwn(doc.edges, target)) {
        const { [target]: _, ...edges } = doc.edges
        return { ...doc, edges }
      }
      if (Object.hasOwn(doc.groups, target)) {
        const { [target]: gone, ...groups } = doc.groups
        const key = sectionOfGroup(doc, target)
        const figure = gone!.template || drawsSets(doc, key)
        const whole = contents ? contents === 'remove' : figure
        if (figure || whole) {
          const inside = (g: string | undefined): boolean => g !== undefined && (g === target || inside(doc.groups[g]?.parent))
          if (key !== target) ctx.rewire(key)
          if (whole) {
            const rest = <T extends { id: string }>(items: Record<string, T>, at: (item: T) => string | undefined) => Object.fromEntries(Object.entries(items).filter(([, v]) => !inside(at(v))))
            return dropDanglingEdges({ ...doc, nodes: rest(doc.nodes, (n) => n.group), groups: rest(doc.groups, (g) => g.id), zones: rest(doc.zones, (z) => zoneAt(z.id).section) })
          }
          // Keep what was released in place, so that it does not mix with the rest and get laid out again.
          const up = gone!.parent ?? null
          const nodes = Object.fromEntries(
            Object.entries(doc.nodes).map(([k, n]) => [k, inside(n.group) ? patched(n, { ...(n.group === target && { group: up }), ...(gone!.template && { zone: null }), pinned: true }) : n]),
          )
          const freed = Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, g.parent === target ? patched(g, { parent: up }) : g]))
          return dropDanglingEdges({ ...doc, nodes, groups: freed, zones: Object.fromEntries(Object.entries(doc.zones).filter(([k]) => zoneAt(k).section !== target)) })
        }
        const lift = <T extends object>(items: Record<string, T>, key: 'group' | 'parent') =>
          Object.fromEntries(Object.entries(items).map(([k, v]) => [k, (v as Record<string, unknown>)[key] === target ? patched(v, { [key]: gone!.parent ?? null }) : v]))
        return dropDanglingEdges({ ...doc, nodes: lift(doc.nodes, 'group'), groups: lift(groups, 'parent') })
      }
      const { set } = nodeOf(doc, target)
      const home = sectionOf(doc, doc.nodes[target]!)
      const { [target]: _, ...rest } = doc.nodes
      if (!set) return dropDanglingEdges({ ...doc, nodes: rest })
      ctx.rewire(home)
      const nodes = Object.fromEntries(Object.entries(rest).map(([k, n]) => [k, n.in?.includes(target) ? { ...n, in: n.in.filter((v) => v !== target) } : n]))
      return dropDanglingEdges({ ...doc, nodes })
    },
  }),

  set_meta: define({
    description: 'Change the title, theme or the language of zone titles.',
    input: z.object({ title: label.optional(), theme: z.enum(Object.keys(themes) as [string, ...string[]]).optional(), lang: z.enum(langs).optional() }),
    run: (doc, fields) => ({ ...doc, meta: patched(doc.meta, fields) }),
  }),

  set_template: define({
    description: 'Choose the template. Only possible while the diagram is empty.',
    input: z.object({ template: z.enum(Object.keys(templates) as [string, ...string[]]) }),
    run(doc, { template }, { actor }) {
      if (Object.keys(doc.nodes).length) throw new CommandError('The template can only change while the diagram is empty')
      if (actor.kind === 'agent' && doc.meta.chosen) throw new CommandError(`The user chose the "${doc.meta.template}" template. Keep it.`)
      return { ...doc, groups: {}, zones: {}, meta: { ...doc.meta, template, ...(actor.kind === 'human' && { chosen: true }) } }
    },
  }),
}

export type CommandName = keyof typeof commands
export type Command = { [K in CommandName]: { type: K } & z.input<(typeof commands)[K]['input']> }[CommandName]

const schemaFor = (names: CommandName[]) => {
  const options = names.map((name) => z.object({ type: z.literal(name).describe(commands[name].description), ...commands[name].input.shape }))
  return z.discriminatedUnion('type', options as unknown as [z.ZodObject<{ type: z.ZodLiteral<CommandName> }>])
}
const names = Object.keys(commands) as CommandName[]
export const commandSchema = schemaFor(names)
/** The built-in chat settles the frame before drawing, so it has no command to change it midway. */
export const chatCommandSchema = schemaFor(names.filter((n) => n !== 'set_template'))

/** If the AI's layout moved two shapes far from each other's old position, release the path that was adjusted for the old positions. */
function loosened(doc: Doc, before: Doc): Doc {
  const apart = (at: Doc, { from, to }: Edge) => {
    const [a, b] = [endOf(at, from), endOf(at, to)]
    return a && b && [b.x - a.x, b.y - a.y]
  }
  const stale = Object.values(doc.edges).filter((e) => {
    const [now, was] = e.route ? [apart(doc, e), apart(before, e)] : []
    return now && was && Math.hypot(now[0]! - was[0]!, now[1]! - was[1]!) > 48
  })
  return stale.reduce((d, e) => putEdge(d, patched(e, { route: null })), doc)
}

/** Runs a batch of commands. If any of them fails it throws, so a batch is never applied in part. A drawing and its outline share chosen, so that both flow the same way. */
export function execute(doc: Doc, batch: Command[], actor: Actor, chosen?: Chosen): Doc {
  const pending: string[] = []
  const cells: Record<string, Cell> = {}
  const rewritten: string[] = []
  const resized: Request['resized'] = new Map()
  const rewired: Request['rewired'] = new Set()
  const tidied: Request['tidied'] = new Set()
  const sides: Request['sides'] = {}
  const before = doc
  const ctx: Context = {
    actor,
    arrange(nodeId, cell) {
      if (!pending.includes(nodeId)) pending.push(nodeId)
      if (cell) cells[nodeId] = cell
    },
    rewrite(nodeId) {
      rewritten.push(nodeId)
      ctx.rewire(sectionOf(doc, doc.nodes[nodeId]!))
    },
    resize(nodeId, scale) {
      resized.set(nodeId, scale)
    },
    rewire(section) {
      if (actor.kind === 'agent') rewired.add(section)
    },
    tidy(section) {
      tidied.add(section)
      rewired.add(section)
    },
    beside(id, side) {
      sides[id] = side
    },
  }
  batch.forEach(({ type, ...input }, i) => {
    const spec = commands[type] as unknown as CommandSpec<z.ZodObject>
    try {
      if ('icon' in input && input.icon && !isIconId(input.icon)) throw new CommandError(`"${input.icon}" is not an icon id`)
      doc = spec.run(doc, input, ctx)
    } catch (error) {
      if (error instanceof CommandError) throw new CommandError(`changes[${i}] ${type}: ${error.message}`)
      throw error
    }
  })
  const placed = arrange(doc, before, { ids: pending, cells, rewritten, resized, rewired, tidied, sides, chosen })
  return actor.kind === 'agent' ? loosened(placed, before) : placed
}

/** The preview on the screen for choosing a structure. It is drawn by the real engine, so it always matches the result. */
export function sampleDoc(template: string): Doc {
  const { sample, zones, flow } = templateOf(template)
  const enclose = flow === 'sets' ? 'add_set' : 'add_group'
  const where = (at?: string) => (!at ? {} : zones.length ? { zone: at } : { group: at })
  return execute(
    { ...emptyDoc({ template }) },
    [
      ...(sample.groups ?? []).map(([id, parent]): Command => ({ type: enclose, id, label: ' - ', ...(parent && { parent }) })),
      ...sample.nodes.map(([id, at, shape], i): Command => ({
        type: 'add_node',
        id,
        label: '-',
        ...(shape && { shape }),
        ...(template === 'erd' && { columns: ['id', 'name'] }),
        ...where(at),
        ...(flow === 'free' && { cell: { col: i % 2, row: i >> 1 } }),
      })),
      ...sample.links.map(([from, to]): Command => ({ type: 'connect', from, to })),
    ],
    { kind: 'agent', id: 'sample', name: '' },
  )
}
