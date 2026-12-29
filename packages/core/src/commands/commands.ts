import { z } from 'zod'
import { endOf } from '../geometry/boxes.ts'
import { arrange, type Cell, type Chosen, type Request } from '../layout/index.ts'
import { emptyDoc, type Actor, type Doc, type Edge } from '../model/model.ts'
import { sectionOf } from '../model/sections.ts'
import { templateOf } from '../model/templates.ts'
import { CommandError, patched, type CommandSpec, type Context } from './define.ts'
import { clear, remove, set_meta, set_template, tidy } from './diagram.ts'
import { connect, putEdge, update_edge } from './edges.ts'
import { add_group, add_section, set_zone, update_group } from './groups.ts'
import { add_node, add_set, place_beside, reorder, update_node } from './nodes.ts'

export { CommandError }

const isIconId = (v: string) => /^[a-z0-9-]+:[\p{L}\p{M}\p{N}-]+$/u.test(v)

/**
 * Everything that can be done to a diagram. People and the AI use the same commands, and `web/test/controls.test.ts` names the control on screen for each of them.
 * Only defaults look at who asks: a change by the AI lays its section out again, and it may not undo what a person decided.
 */
export const commands = {
  add_node,
  add_set,
  update_node,
  reorder,
  set_zone,
  clear,
  place_beside,
  tidy,
  connect,
  update_edge,
  add_section,
  add_group,
  update_group,
  remove,
  set_meta,
  set_template,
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
