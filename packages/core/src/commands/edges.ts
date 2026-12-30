import { z } from 'zod'
import { messagesWith } from '../geometry/messages.ts'
import { lookSchema, sidesOf, type Doc, type Edge } from '../model/model.ts'
import { linkable, sectionOfEnd, sectionOfGroup, templateIn } from '../model/sections.ts'
import { CommandError, define, fitting, nodeOf, patched, requireNew } from './define.ts'
import { coord, heads, id, label, line, nullable, opacity, rough, shapeLook, weight } from './fields.ts'

const relation = lookSchema.shape.relation.optional().describe('Between two tables only. "from" is the first side: users to orders is 1:N. Default 1:N')
const edgeLook = { stroke: shapeLook.stroke, weight, line, rough, heads, opacity }
const after = id.nullish().describe('Sequence template only. Id of the message this one comes right after; null for the very first. Omit to put it last')

const side = z.enum(['l', 'r', 't', 'b'])
export const routeSchema = z.object({ from: side, to: side, via: z.array(coord).max(40) })
export const sidesSchema = z.object({ from: side.optional(), to: side.optional() })
export const labelAtSchema = z.object({ t: z.number().min(0).max(1), dx: coord, dy: coord })

const edgeOf = (doc: Doc, edgeId: string): Edge => {
  const edge = Object.hasOwn(doc.edges, edgeId) ? doc.edges[edgeId] : undefined
  if (!edge) throw new CommandError(`Edge "${edgeId}" does not exist. Existing: ${Object.keys(doc.edges).join(', ') || '(none)'}`)
  return edge
}
export const putEdge = (doc: Doc, edge: Edge): Doc => ({ ...doc, edges: { ...doc.edges, [edge.id]: edge } })
const tablesAt = (doc: Doc, { from, to }: { from: string; to: string }) => Boolean(doc.nodes[from]?.columns && doc.nodes[to]?.columns)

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
    if (doc.groups[end].around && (other === end || doc.groups[end].around.includes(other))) throw new CommandError(`"${end}" goes around "${other}". Connect it to something outside.`)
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

export const connect = define({
  description: 'Draw an arrow. Each end is a box, or a group when the arrow is about all of it.',
  input: z.object({
    id: id.optional().describe('Defaults to "<from>-<to>"'),
    from: id,
    to: id,
    label: label.optional().describe('Short. Omit if both ends already make it obvious.'),
    relation,
    dashed: z.boolean().optional().describe('In the background, only after a failure, or a reply in a sequence'),
    stroke: edgeLook.stroke,
    heads: heads.describe('both when each side sends at any time'),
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
})

export const update_edge = define({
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
})
