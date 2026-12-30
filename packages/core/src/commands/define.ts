import { z } from 'zod'
import { type Cell } from '../layout/index.ts'
import { lookKeys, lookSchema, type Actor, type Doc, type Group, type Node, type Scale } from '../model/model.ts'
import { templateIn, type SectionKey } from '../model/sections.ts'

/** An invalid request that the user or the AI can fix. The AI reads the message, so word it so that it can correct itself. */
export class CommandError extends Error {}

export interface Context {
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

export interface CommandSpec<S extends z.ZodObject> {
  description: string
  input: S
  run(doc: Doc, input: z.infer<S>, ctx: Context): Doc
}

export const define = <S extends z.ZodObject>(spec: CommandSpec<S>) => spec

/** Drops styling that does not apply to the target. */
export const fitting = <T extends object>(kind: keyof typeof lookKeys, fields: T): T =>
  Object.fromEntries(Object.entries(fields).filter(([key]) => !(key in lookSchema.shape) || (lookKeys[kind] as string[]).includes(key))) as T

/** undefined means "leave as is", null means "clear" */
export const patched = <T extends object>(target: T, fields: Record<string, unknown>): T => {
  const next = { ...target } as Record<string, unknown>
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue
    if (value === null || value === false) delete next[key]
    else next[key] = value
  }
  return next as T
}

export const nodeOf = (doc: Doc, nodeId: string): Node => {
  const node = Object.hasOwn(doc.nodes, nodeId) ? doc.nodes[nodeId] : undefined
  if (!node) throw new CommandError(`Node "${nodeId}" does not exist. Existing: ${Object.keys(doc.nodes).join(', ') || '(none)'}`)
  return node
}
export const groupOf = (doc: Doc, groupId: string): Group => {
  const group = Object.hasOwn(doc.groups, groupId) ? doc.groups[groupId] : undefined
  if (!group) throw new CommandError(`Group "${groupId}" does not exist. Existing: ${Object.keys(doc.groups).join(', ') || '(none)'}`)
  return group
}
/** A group that something can go into. An outline has nothing in it. */
export const homeOf = (doc: Doc, groupId: string): Group => {
  const group = groupOf(doc, groupId)
  if (group.around) throw new CommandError(`"${groupId}" is only an outline around boxes, so nothing can go into it`)
  return group
}
export const putGroup = (doc: Doc, group: Group): Doc => ({ ...doc, groups: { ...doc.groups, [group.id]: group } })
export const putNode = (doc: Doc, node: Node): Doc => ({ ...doc, nodes: { ...doc.nodes, [node.id]: node } })
export const requireNew = (doc: Doc, newId: string) => {
  if (Object.hasOwn(doc.nodes, newId) || Object.hasOwn(doc.edges, newId) || Object.hasOwn(doc.groups, newId)) throw new CommandError(`"${newId}" is already used`)
}
export const drawsSets = (doc: Doc, key: SectionKey) => templateIn(doc, key).flow === 'sets'
