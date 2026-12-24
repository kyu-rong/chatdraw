import { z } from 'zod'
import { langs } from './locale.ts'
import { arrange, besideOf, zoneBoxes, type Cell } from './layout.ts'
import { boxOf, sizeOf } from './geometry.ts'
import { dropDanglingEdges, emptyDoc, kindOf, linkSchema, lookKeys, lookSchema, shapes, stacked, type Actor, type Doc, type Edge, type Group, type Node } from './model.ts'
import { templateOf, templates } from './templates.ts'
import { themes } from './themes.ts'

/** 사용자나 AI가 고칠 수 있는 잘못된 요청. 메시지는 AI가 읽고 스스로 고칠 수 있게 쓴다. */
export class CommandError extends Error {}

interface Context {
  actor: Actor
  /** 배치가 필요한 노드를 모아 두었다가 명령 묶음이 끝난 뒤 한 번에 배치한다. */
  arrange(id: string, cell?: Cell): void
  /** 글자가 바뀌어 상자의 폭을 다시 정해야 한다. */
  rewrite(id: string): void
  /** AI가 연결만 바꿨을 때도 흐름에 맞게 다시 배치하도록 알린다. */
  rewire(): void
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
const note = z.string().trim().min(1).max(80)
const icon = z.string().max(120).refine((v) => /^[a-z0-9-]+:[\p{L}\p{M}\p{N}-]+$/u.test(v), 'not an icon id')
const coord = z.number().finite().min(-1e6).max(1e6)
const size = z.number().finite().min(8).max(20000)
/** 사람이 그린 도형은 이름 없이 둘 수 있고, 테두리 없는 글자는 길게 쓸 수 있다. */
const anyLabel = z.string().trim().max(5000)
const checkLabel = (text: string | undefined, kind: string | undefined) => {
  if (kind !== 'text' && (text?.length ?? 0) > 80) throw new CommandError('A label has at most 80 characters')
}
const shape = z.enum(shapes)
const flowShape = z.enum(['rect', 'pill', 'diamond']).optional().describe('Flowchart template only. pill: start or end, diamond: decision, rect: step (default)')
const members = z.array(id).min(1).max(3).optional().describe('Venn template only. Every circle this item belongs to')
const look = lookSchema.partial().shape
const nullableLook = Object.fromEntries(Object.entries(look).map(([k, v]) => [k, v.nullable()])) as { [K in keyof typeof look]: z.ZodNullable<(typeof look)[K]> }
/** 그 대상에 해당하지 않는 꾸밈은 버린다. */
const fitting = <T extends object>(kind: keyof typeof lookKeys, fields: T): T =>
  Object.fromEntries(Object.entries(fields).filter(([key]) => !(key in look) || (lookKeys[kind] as string[]).includes(key))) as T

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
const putEdge = (doc: Doc, edge: Edge): Doc => ({ ...doc, edges: { ...doc.edges, [edge.id]: edge } })
const requireNew = (doc: Doc, newId: string) => {
  if (Object.hasOwn(doc.nodes, newId) || Object.hasOwn(doc.edges, newId) || Object.hasOwn(doc.groups, newId)) throw new CommandError(`"${newId}" is already used`)
}
const checkZone = (doc: Doc, zone: string | undefined) => {
  const zones = templateOf(doc.meta.template).zones
  if (zones.length === 0 || zones.some((z) => z.id === zone)) return
  throw new CommandError(`Template "${doc.meta.template}" needs a zone, one of: ${zones.map((z) => z.id).join(', ')}`)
}
const drawsSets = (doc: Doc) => templateOf(doc.meta.template).flow === 'sets'
const checkSets = (doc: Doc, ids: string[] | undefined) => {
  if (!drawsSets(doc)) {
    if (ids) throw new CommandError('"in" is only for the venn template')
    return
  }
  const sets = Object.values(doc.nodes).filter((n) => n.set).map((n) => n.id)
  if (ids && new Set(ids.map((v) => doc.nodes[v]?.group)).size > 1) throw new CommandError('Circles in "in" must belong to the same group')
  if (!ids || ids.some((v) => !sets.includes(v))) throw new CommandError(`Every item needs "in" with the circles it belongs to. Circles: ${sets.join(', ') || '(none, use add_set first)'}`)
}
const checkShape = (doc: Doc, wanted: string | undefined) => {
  if (wanted && wanted !== 'rect' && doc.meta.template !== 'flowchart') throw new CommandError(`"${wanted}" is only for the flowchart template`)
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
      label: label.describe('Name only, 1-3 words, e.g. "ElastiCache"'),
      note: note.optional().describe('Role or detail shown smaller under the name, e.g. "CDN cache"'),
      zone: z.string().optional().describe('Zone id of the current template. Omit when the template has no zones.'),
      group: id.optional().describe('Innermost group that contains this box'),
      icon: icon.optional().describe('Icon id returned by search_icons, e.g. logos:redis'),
      emphasis: z.boolean().optional().describe('Use for the one thing the reader must notice'),
      shape: flowShape,
      in: members,
      cell: z.object({ col: z.int().min(-50).max(50), row: z.int().min(-50).max(50) }).optional().describe('Rough grid cell. Free template only.'),
    }),
    run(doc, { cell, ...input }, ctx) {
      requireNew(doc, input.id)
      checkZone(doc, input.zone)
      checkSets(doc, input.in)
      checkShape(doc, input.shape)
      if (input.group) groupOf(doc, input.group)
      ctx.arrange(input.id, cell)
      if (input.in) return putNode(doc, { id: input.id, label: input.label, x: 0, y: 0, shape: 'text', size: 14, in: [...new Set(input.in)], ...(input.emphasis && { emphasis: true }) })
      // 내용까지 모두 지운 영역에 다시 그리면 영역도 처음 상태로 돌아온다.
      if (doc.zones[input.zone!]?.hidden && !Object.values(doc.nodes).some((n) => n.zone === input.zone)) {
        const { [input.zone!]: _gone, ...zones } = doc.zones
        doc = { ...doc, zones }
      }
      return putNode(doc, patched({ id: input.id, label: input.label, x: 0, y: 0 } as Node, input))
    },
  }),

  add_set: define({
    description: 'Add a circle to a Venn diagram, 3 at most in each group. Add circles before the items inside them. Only for the venn template.',
    audience: 'everyone',
    input: z.object({ id, label: label.describe('Name of the circle, 1-3 words'), group: id.optional().describe('The figure this circle belongs to, when the diagram shows several') }),
    run(doc, input, ctx) {
      requireNew(doc, input.id)
      if (!drawsSets(doc)) throw new CommandError('Circles are only for the venn template')
      if (input.group) groupOf(doc, input.group)
      if (Object.values(doc.nodes).filter((n) => n.set && n.group === input.group).length >= 3) throw new CommandError('One Venn diagram has at most 3 circles. Put another one in its own group (add_group).')
      ctx.arrange(input.id)
      return putNode(doc, { ...input, x: 0, y: 0, shape: 'ellipse', set: 'top', z: -1 })
    },
  }),

  draw_node: define({
    description: 'Draw a shape at an exact point.',
    audience: 'human',
    input: z.object({ id, label: anyLabel, x: coord, y: coord, w: size.optional(), h: size.optional(), shape: shape.optional(), angle: z.number().optional(), note: note.optional(), icon: icon.optional(), emphasis: z.boolean().optional(), link: linkSchema.optional(), group: id.optional(), set: z.enum(['top', 'bottom']).optional(), in: z.array(id).optional(), ...look }),
    run(doc, input) {
      requireNew(doc, input.id)
      checkLabel(input.label, input.shape)
      if (input.group) groupOf(doc, input.group)
      // 벤 다이어그램에서는 손으로 그린 원도 비쳐 보이고 글자 아래에 놓인다.
      if (drawsSets(doc) && input.shape === 'ellipse' && !input.set) input = { ...input, set: 'top', fill: input.fill === 'none' ? undefined : input.fill }
      // 순서를 바꾼 적이 있는 그림에서도 새로 그린 것이 맨 위에 온다.
      const z = Math.max(0, ...Object.values(doc.nodes).map((n) => n.z ?? 0))
      return putNode(doc, patched({ id: input.id, label: input.label, x: input.x, y: input.y, pinned: true } as Node, { ...fitting(kindOf(input), input), z: input.set ? -1 : z || undefined, ...(input.shape === 'text' && { h: undefined }) }))
    },
  }),

  update_node: define({
    description: 'Change a box. Pass null to clear note, icon or group.',
    audience: 'everyone',
    input: z.object({ id, label: anyLabel.optional(), note: note.nullish(), zone: z.string().optional(), group: id.nullish(), icon: icon.nullish(), emphasis: z.boolean().optional(), shape: flowShape, in: members }),
    run(doc, { id: nodeId, ...fields }, ctx) {
      const node = nodeOf(doc, nodeId)
      checkLabel(fields.label, node.shape)
      checkShape(doc, fields.shape)
      if (fields.in) {
        checkSets(doc, fields.in)
        if (node.set) throw new CommandError(`"${nodeId}" is a circle, not an item`)
        ctx.arrange(nodeId)
      }
      if (fields.shape && fields.shape !== (node.shape ?? 'rect')) ctx.arrange(nodeId)
      if (fields.zone !== undefined) {
        checkZone(doc, fields.zone)
        if (fields.zone !== node.zone) ctx.arrange(nodeId)
      }
      if (fields.group) groupOf(doc, fields.group)
      if (fields.group !== undefined && (fields.group ?? undefined) !== node.group) ctx.arrange(nodeId)
      if (fields.label !== undefined || fields.note !== undefined || fields.icon !== undefined) ctx.rewrite(nodeId)
      return putNode(doc, patched(node, fields))
    },
  }),

  move_node: define({
    description: 'Move a box to an exact point and keep it there.',
    audience: 'human',
    input: z.object({ id, x: coord, y: coord }),
    run: (doc, { id: nodeId, x, y }) => putNode(doc, { ...nodeOf(doc, nodeId), x, y, pinned: true }),
  }),

  resize_node: define({
    description: 'Set the size, position and rotation of a shape.',
    audience: 'human',
    input: z.object({ id, x: coord, y: coord, w: size, h: size, angle: z.number().finite().optional() }),
    run: (doc, { id: nodeId, angle, ...box }) => {
      const { angle: was, ...node } = nodeOf(doc, nodeId)
      const turned = (((angle ?? was ?? 0) % 360) + 360) % 360
      const next = { ...node, x: box.x, y: box.y, pinned: true, ...(turned && { angle: turned }) }
      if (node.shape !== 'text') return putNode(doc, { ...next, w: box.w, h: box.h })
      // 글자는 높이가 바뀌면 글자 크기를, 폭만 바뀌면 줄을 바꾸는 자리를 고친다.
      const { w, h } = sizeOf(nodeOf(doc, nodeId))
      const k = box.h / h
      if (k === 1) return putNode(doc, box.w === w ? next : { ...next, w: box.w })
      const size = Math.min(400, Math.max(6, Math.round((node.size ?? 20) * k * 10) / 10))
      return putNode(doc, { ...next, size, ...(node.w && { w: Math.round(node.w * k) }) })
    },
  }),

  style: define({
    description: 'Change how a shape or an arrow looks. null goes back to the theme.',
    audience: 'human',
    input: z.object({ id, shape: shape.nullish(), link: linkSchema.nullish(), ...nullableLook }),
    run(doc, { id: target, ...fields }) {
      if (Object.hasOwn(doc.edges, target)) {
        const { shape: _s, link: _l, ...rest } = fields
        return putEdge(doc, patched(edgeOf(doc, target), fitting('edge', rest)))
      }
      const node = nodeOf(doc, target)
      return putNode(doc, patched(node, fitting(kindOf(node), fields)))
    },
  }),

  reorder: define({
    description: 'Move shapes in front of or behind others.',
    audience: 'human',
    input: z.object({ ids: z.array(id).min(1).max(5000), to: z.enum(['front', 'back', 'up', 'down']) }),
    run(doc, { ids, to }) {
      const chosen = new Set(ids)
      const order = stacked(doc)
      const mine = order.filter((n) => chosen.has(n.id))
      if (!mine.length) return doc
      const rest = order.filter((n) => !chosen.has(n.id))
      let at = to === 'front' ? rest.length : 0
      if (to === 'up' || to === 'down') {
        // 겹치지 않은 것과 순서를 바꾸면 아무 변화도 보이지 않으므로, 실제로 겹친 다음 도형을 넘어간다.
        const touches = (n: Node) => mine.some((m) => {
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
    audience: 'human',
    input: z.object({ id, title: label.nullish(), box: z.object({ x: coord, y: coord, w: size, h: size }).optional(), hidden: z.boolean().optional(), ...nullableLook }),
    run(doc, { id: zoneId, box, ...fields }) {
      if (!templateOf(doc.meta.template).zones.some((z) => z.id === zoneId)) throw new CommandError(`Zone "${zoneId}" does not exist`)
      const zones = { ...doc.zones }
      const nodes = { ...doc.nodes }
      if (box || fields.hidden) {
        // 영역들은 서로 맞춰 크기를 정하므로, 하나를 옮길 때 나머지가 따라 움직이지 않게 지금 자리에 고정한다.
        for (const [other, now] of zoneBoxes(doc)) zones[other] = { ...zones[other], id: other, ...now }
        for (const n of Object.values(nodes)) if (n.zone === zoneId) nodes[n.id] = { ...n, pinned: true }
      }
      zones[zoneId] = patched({ ...zones[zoneId], id: zoneId, ...box }, fitting('shape', fields))
      return { ...doc, nodes, zones }
    },
  }),

  clear: define({
    description: 'Remove everything from the diagram.',
    audience: 'human',
    input: z.object({}),
    run: (doc) => ({ ...doc, nodes: {}, edges: {}, groups: {}, zones: {} }),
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
    run(doc, input, ctx) {
      ctx.rewire()
      nodeOf(doc, input.from)
      nodeOf(doc, input.to)
      if (input.from === input.to) throw new CommandError('Self connections are not supported')
      const edgeId = input.id ?? `${input.from}-${input.to}`
      requireNew(doc, edgeId)
      return putEdge(doc, patched({ id: edgeId, from: input.from, to: input.to } as Edge, { ...input, id: edgeId }))
    },
  }),

  update_edge: define({
    description: 'Change an arrow, or connect it to other boxes with from and to. Pass null to clear the label.',
    audience: 'everyone',
    input: z.object({ id, from: id.optional(), to: id.optional(), label: label.nullish(), dashed: z.boolean().optional(), emphasis: z.boolean().optional() }),
    run(doc, { id: edgeId, ...fields }, ctx) {
      const edge = patched(edgeOf(doc, edgeId), fields)
      if (fields.from || fields.to) {
        nodeOf(doc, edge.from)
        nodeOf(doc, edge.to)
        if (edge.from === edge.to) throw new CommandError('Self connections are not supported')
        ctx.rewire()
      }
      return putEdge(doc, edge)
    },
  }),

  add_group: define({
    description: 'Add a boundary such as a region, VPC or cluster. Boxes join it through their "group" field; groups nest through "parent". Only for templates without zones. In the venn template each group is one separate figure, and only add_set takes "group".',
    audience: 'everyone',
    input: z.object({ id, label, note: note.optional().describe('Venn template only. One plain sentence under the title, at most 30 characters'), icon: icon.optional(), parent: id.optional() }),
    run(doc, input) {
      requireNew(doc, input.id)
      if (drawsSets(doc) ? input.parent : input.note) throw new CommandError(input.parent ? 'Figures of a Venn diagram cannot nest' : '"note" on a group is only for the venn template')
      if (templateOf(doc.meta.template).zones.length) throw new CommandError(`Template "${doc.meta.template}" already has zones. Use "zone" on boxes instead of groups.`)
      if (input.parent) groupOf(doc, input.parent)
      return putGroup(doc, patched({ id: input.id, label: input.label } as Group, input))
    },
  }),

  update_group: define({
    description: 'Rename a group or change its icon. Pass null to clear the icon.',
    audience: 'everyone',
    input: z.object({ id, label: label.optional(), note: note.nullish(), icon: icon.nullish() }),
    run(doc, { id: groupId, ...fields }, ctx) {
      if (fields.note && !drawsSets(doc)) throw new CommandError('"note" on a group is only for the venn template')
      if (fields.note !== undefined) ctx.rewire()
      return putGroup(doc, patched(groupOf(doc, groupId), fields))
    },
  }),

  remove: define({
    description: 'Remove a box (with its arrows), a single arrow, or a group. Removing a group keeps the boxes inside it, except in the venn template, where the whole figure is removed.',
    audience: 'everyone',
    input: z.object({ id }),
    run(doc, { id: target }, ctx) {
      if (Object.hasOwn(doc.edges, target)) {
        const { [target]: _, ...edges } = doc.edges
        return { ...doc, edges }
      }
      if (Object.hasOwn(doc.groups, target)) {
        const { [target]: gone, ...groups } = doc.groups
        if (drawsSets(doc)) {
          // 사람은 묶음만 풀고, AI는 그림을 통째로 지운다. 풀린 원은 다른 원과 섞여 다시 배치되지 않게 그 자리에 둔다.
          const human = ctx.actor.kind === 'human'
          const nodes = Object.fromEntries(Object.entries(doc.nodes).flatMap(([k, n]) => (n.group !== target ? [[k, n]] : human ? [[k, patched(n, { group: null, pinned: true })]] : [])))
          ctx.rewire()
          return dropDanglingEdges({ ...doc, groups, nodes })
        }
        const lift = <T extends object>(items: Record<string, T>, key: 'group' | 'parent') =>
          Object.fromEntries(Object.entries(items).map(([k, v]) => [k, (v as Record<string, unknown>)[key] === target ? patched(v, { [key]: gone!.parent ?? null }) : v]))
        return { ...doc, nodes: lift(doc.nodes, 'group'), groups: lift(groups, 'parent') }
      }
      const { set } = nodeOf(doc, target)
      const { [target]: _, ...rest } = doc.nodes
      if (!set) return dropDanglingEdges({ ...doc, nodes: rest })
      ctx.rewire()
      const nodes = Object.fromEntries(Object.entries(rest).map(([k, n]) => [k, n.in?.includes(target) ? { ...n, in: n.in.filter((v) => v !== target) } : n]))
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
  const rewritten: string[] = []
  let rewired = false
  const ctx: Context = {
    actor,
    arrange(nodeId, cell) {
      if (!pending.includes(nodeId)) pending.push(nodeId)
      if (cell) cells[nodeId] = cell
    },
    rewrite(nodeId) {
      rewritten.push(nodeId)
      ctx.rewire()
    },
    rewire() {
      rewired ||= actor.kind === 'agent'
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
  return arrange(doc, pending, cells, rewired, rewritten)
}

/** 구조를 고르는 화면의 미리보기. 실제 엔진으로 그리므로 결과와 어긋나지 않는다. */
export function sampleDoc(template: string): Doc {
  const { sample, zones, flow } = templateOf(template)
  const enclose = flow === 'sets' ? 'add_set' : 'add_group'
  const where = (at?: string) => (!at ? {} : zones.length ? { zone: at } : { group: at })
  return execute(
    { ...emptyDoc({ template }) },
    [
      ...(sample.groups ?? []).map(([id, parent]): Command => ({ type: enclose, id, label: ' - ', ...(parent && { parent }) })),
      ...sample.nodes.map(([id, at, shape], i): Command => ({ type: 'add_node', id, label: '-', ...(shape && { shape }), ...where(at), ...(flow === 'free' && { cell: { col: i % 2, row: i >> 1 } }) })),
      ...sample.links.map(([from, to]): Command => ({ type: 'connect', from, to })),
    ],
    { kind: 'agent', id: 'sample', name: '' },
  )
}
