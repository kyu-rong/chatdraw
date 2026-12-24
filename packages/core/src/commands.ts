import { z } from 'zod'
import { langs } from './locale.ts'
import { arrange, besideOf, type Cell } from './layout.ts'
import { dropDanglingEdges, type Actor, type Doc, type Edge, type Node } from './model.ts'
import { templateOf, templates } from './templates.ts'
import { themes } from './themes.ts'

/** 사용자나 AI가 고칠 수 있는 잘못된 요청. 메시지는 AI가 읽고 스스로 고칠 수 있게 쓴다. */
export class CommandError extends Error {}

interface Context {
  actor: Actor
  /** 배치가 필요한 노드를 모아 두었다가 명령 묶음이 끝난 뒤 한 번에 배치한다. */
  arrange(id: string, cell?: Cell): void
}

interface CommandSpec<S extends z.ZodObject> {
  description: string
  /** human: 좌표를 직접 다루는 명령. AI에게는 노출하지 않는다. */
  audience: 'everyone' | 'human'
  input: S
  run(doc: Doc, input: z.infer<S>, ctx: Context): Doc
}

const define = <S extends z.ZodObject>(spec: CommandSpec<S>) => spec

const id = z.string().regex(/^[\w-]{1,64}$/).refine((v) => v !== '__proto__', 'reserved id')
const label = z.string().trim().min(1).max(80)
const icon = z.string().regex(/^[a-z0-9-]+:[a-z0-9-]+$/)
const coord = z.number().finite().min(-1e6).max(1e6)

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
const putNode = (doc: Doc, node: Node): Doc => ({ ...doc, nodes: { ...doc.nodes, [node.id]: node } })
const putEdge = (doc: Doc, edge: Edge): Doc => ({ ...doc, edges: { ...doc.edges, [edge.id]: edge } })
const requireNew = (doc: Doc, newId: string) => {
  if (Object.hasOwn(doc.nodes, newId) || Object.hasOwn(doc.edges, newId)) throw new CommandError(`"${newId}" is already used`)
}
const checkZone = (doc: Doc, zone: string | undefined) => {
  const zones = templateOf(doc.meta.template).zones
  if (zones.length === 0 || zones.some((z) => z.id === zone)) return
  throw new CommandError(`Template "${doc.meta.template}" needs a zone, one of: ${zones.map((z) => z.id).join(', ')}`)
}
/** undefined는 "그대로", null은 "지우기" */
const patched = <T extends object>(target: T, fields: Record<string, unknown>): T => {
  const next = { ...target } as Record<string, unknown>
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue
    if (value === null || value === false) delete next[key]
    else next[key] = value
  }
  return next as T
}

export const commands = {
  add_node: define({
    description: 'Add a box. The engine decides the exact position from zone and connections.',
    audience: 'everyone',
    input: z.object({
      id,
      label,
      zone: z.string().optional().describe('Zone id of the current template. Omit only for the free template.'),
      icon: icon.optional().describe('Icon id returned by search_icons, e.g. logos:redis'),
      emphasis: z.boolean().optional().describe('Use for the one thing the reader must notice'),
      cell: z.object({ col: z.int().min(-50).max(50), row: z.int().min(-50).max(50) }).optional().describe('Rough grid cell. Free template only.'),
    }),
    run(doc, { cell, ...input }, ctx) {
      requireNew(doc, input.id)
      checkZone(doc, input.zone)
      ctx.arrange(input.id, cell)
      return putNode(doc, patched({ id: input.id, label: input.label, x: 0, y: 0 } as Node, input))
    },
  }),

  draw_node: define({
    description: 'Draw a box at an exact point.',
    audience: 'human',
    input: z.object({ id, label, x: coord, y: coord }),
    run(doc, input) {
      requireNew(doc, input.id)
      return putNode(doc, { ...input, pinned: true })
    },
  }),

  update_node: define({
    description: 'Change the label, icon, zone or emphasis of a box. Pass null to clear the icon.',
    audience: 'everyone',
    input: z.object({ id, label: label.optional(), zone: z.string().optional(), icon: icon.nullish(), emphasis: z.boolean().optional() }),
    run(doc, { id: nodeId, ...fields }, ctx) {
      const node = nodeOf(doc, nodeId)
      if (fields.zone !== undefined) {
        checkZone(doc, fields.zone)
        if (fields.zone !== node.zone) ctx.arrange(nodeId)
      }
      return putNode(doc, patched(node, fields))
    },
  }),

  move_node: define({
    description: 'Move a box to an exact point and keep it there.',
    audience: 'human',
    input: z.object({ id, x: coord, y: coord }),
    run: (doc, { id: nodeId, x, y }) => putNode(doc, { ...nodeOf(doc, nodeId), x, y, pinned: true }),
  }),

  place_beside: define({
    description: 'Put a box next to another one. Only when the user asked for that placement.',
    audience: 'everyone',
    input: z.object({
      id,
      anchor: id,
      side: z.enum(['left', 'right', 'above', 'below']),
      overridePinned: z.boolean().optional().describe('Set true only if the user explicitly asked to move this pinned box'),
    }),
    run(doc, { id: nodeId, anchor, side, overridePinned }, ctx) {
      const node = nodeOf(doc, nodeId)
      nodeOf(doc, anchor)
      if (nodeId === anchor) throw new CommandError('A box cannot be placed beside itself')
      if (node.pinned && ctx.actor.kind === 'agent' && !overridePinned) {
        throw new CommandError(`"${nodeId}" was positioned by the user. Leave it unless they asked to move it.`)
      }
      return putNode(doc, { ...node, ...besideOf(doc, nodeId, anchor, side), pinned: true })
    },
  }),

  connect: define({
    description: 'Draw an arrow between two boxes.',
    audience: 'everyone',
    input: z.object({
      id: id.optional().describe('Defaults to "<from>-<to>"'),
      from: id,
      to: id,
      label: label.optional().describe('Short. Omit if both ends already make it obvious.'),
      dashed: z.boolean().optional().describe('Asynchronous or optional relation'),
      emphasis: z.boolean().optional(),
    }),
    run(doc, input) {
      nodeOf(doc, input.from)
      nodeOf(doc, input.to)
      if (input.from === input.to) throw new CommandError('Self connections are not supported')
      const edgeId = input.id ?? `${input.from}-${input.to}`
      requireNew(doc, edgeId)
      return putEdge(doc, patched({ id: edgeId, from: input.from, to: input.to } as Edge, { ...input, id: edgeId }))
    },
  }),

  update_edge: define({
    description: 'Change an arrow. Pass null to clear the label.',
    audience: 'everyone',
    input: z.object({ id, label: label.nullish(), dashed: z.boolean().optional(), emphasis: z.boolean().optional() }),
    run: (doc, { id: edgeId, ...fields }) => putEdge(doc, patched(edgeOf(doc, edgeId), fields)),
  }),

  remove: define({
    description: 'Remove a box (with its arrows) or a single arrow.',
    audience: 'everyone',
    input: z.object({ id }),
    run(doc, { id: target }) {
      if (Object.hasOwn(doc.edges, target)) {
        const { [target]: _, ...edges } = doc.edges
        return { ...doc, edges }
      }
      nodeOf(doc, target)
      const { [target]: _, ...nodes } = doc.nodes
      return dropDanglingEdges({ ...doc, nodes })
    },
  }),

  set_meta: define({
    description: 'Change the title, theme or the language of zone titles.',
    audience: 'everyone',
    input: z.object({ title: label.optional(), theme: z.enum(Object.keys(themes) as [string, ...string[]]).optional(), lang: z.enum(langs).optional() }),
    run: (doc, fields) => ({ ...doc, meta: patched(doc.meta, fields) }),
  }),

  set_template: define({
    description: 'Choose the template. Only possible while the diagram is empty.',
    audience: 'everyone',
    input: z.object({ template: z.enum(Object.keys(templates) as [string, ...string[]]) }),
    run(doc, { template }) {
      if (Object.keys(doc.nodes).length) throw new CommandError('The template can only change while the diagram is empty')
      return { ...doc, meta: { ...doc.meta, template } }
    },
  }),
}

export type CommandName = keyof typeof commands
export type Command = { [K in CommandName]: { type: K } & z.input<(typeof commands)[K]['input']> }[CommandName]

const schemaFor = (names: CommandName[]) => {
  const options = names.map((name) =>
    z.object({ type: z.literal(name).describe(commands[name].description), ...commands[name].input.shape }),
  )
  return z.discriminatedUnion('type', options as unknown as [z.ZodObject<{ type: z.ZodLiteral<CommandName> }>])
}
const names = Object.keys(commands) as CommandName[]
export const commandSchema = schemaFor(names)
export const agentCommandSchema = schemaFor(names.filter((n) => commands[n].audience === 'everyone'))

/** 명령 묶음을 실행한다. 하나라도 실패하면 예외를 던지므로 일부만 반영되는 일은 없다. */
export function execute(doc: Doc, batch: Command[], actor: Actor): Doc {
  const pending: string[] = []
  const cells: Record<string, Cell> = {}
  const ctx: Context = {
    actor,
    arrange(nodeId, cell) {
      if (!pending.includes(nodeId)) pending.push(nodeId)
      if (cell) cells[nodeId] = cell
    },
  }
  batch.forEach(({ type, ...input }, i) => {
    const spec = commands[type] as unknown as CommandSpec<z.ZodObject>
    if (spec.audience === 'human' && actor.kind !== 'human') throw new CommandError(`"${type}" is not available to agents`)
    try {
      doc = spec.run(doc, input, ctx)
    } catch (error) {
      if (error instanceof CommandError) throw new CommandError(`changes[${i}] ${type}: ${error.message}`)
      throw error
    }
  })
  return arrange(doc, pending, cells)
}
