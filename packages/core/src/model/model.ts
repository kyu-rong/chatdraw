import { z } from 'zod'
import type { Lang } from './locale.ts'

export const shapes = ['rect', 'pill', 'ellipse', 'diamond', 'text'] as const
export type ShapeName = (typeof shapes)[number]

/** Styling chosen by a person. Anything not set follows the theme. Colors are names or #rrggbb, and names resolve to the colors of the theme. */
export interface Look {
  stroke?: string
  /** none means empty, so what is behind shows through. */
  fill?: string
  weight?: 1 | 2 | 3
  line?: 'solid' | 'dashed' | 'dotted'
  /** How hand-drawn it looks */
  rough?: 0 | 1 | 2
  corners?: 'sharp' | 'round'
  /** 0 to 100 */
  opacity?: number
  /** Size of borderless text */
  size?: number
  /** Which ends have an arrowhead */
  heads?: 'none' | 'end' | 'both'
  /** The relation between two tables. Instead of arrowheads, each end shows whether it is one or many. */
  relation?: Relation
}
export const relations = ['1:1', '1:N', 'N:M'] as const
export type Relation = (typeof relations)[number]

const color = z.string().regex(/^([a-z]{3,10}|#[0-9a-f]{6})$/)
export const lookSchema = z.object({
  stroke: color,
  fill: color,
  weight: z.literal([1, 2, 3]),
  line: z.enum(['solid', 'dashed', 'dotted']),
  rough: z.literal([0, 1, 2]),
  corners: z.enum(['sharp', 'round']),
  opacity: z.number().min(0).max(100),
  size: z.number().min(6).max(400),
  heads: z.enum(['none', 'end', 'both']),
  relation: z.enum(relations),
})
/** What can be styled differs by target. */
export const lookKeys = {
  shape: ['stroke', 'fill', 'weight', 'line', 'rough', 'corners', 'opacity'],
  text: ['stroke', 'size', 'opacity'],
  edge: ['stroke', 'weight', 'line', 'rough', 'heads', 'relation', 'opacity'],
  group: ['stroke', 'fill', 'line'],
  outline: ['stroke', 'line'],
} satisfies Record<string, (keyof Look)[]>
export const kindOf = (item: { id?: string; from?: string; shape?: ShapeName }): keyof typeof lookKeys => (item.from ? 'edge' : item.shape === 'text' ? 'text' : 'shape')
/** Blocks addresses that would run a script when opened. */
export const linkSchema = z
  .string()
  .max(2000)
  .regex(/^https?:\/\/\S+$/i)

/** Documents are immutable. Unchanged nodes keep their object identity, which diff and the render cache rely on. */
export interface Node extends Look {
  id: string
  label: string
  /** A description in small text under the name, holding a role or a technology. */
  note?: string
  /** Columns of a database table. Each is one line, such as "user_id bigint FK". */
  columns?: string[]
  x: number
  y: number
  w?: number
  h?: number
  shape?: ShapeName
  /** Clockwise rotation in degrees */
  angle?: number
  /** Order when shapes overlap. Higher is on top. */
  z?: number
  link?: string
  zone?: string
  /** The innermost group around this node */
  group?: string
  /** A circle of a Venn diagram. The value is the side the name is written on. The middle is left empty because circles overlap there. */
  set?: 'top' | 'bottom'
  /** Ids of the circles this item belongs to. With two or more, it goes where they overlap. */
  in?: string[]
  icon?: string
  /** Who is in a picture of people, in the order of the picture. The same name has the same look everywhere in the diagram. */
  people?: string[]
  emphasis?: boolean
  /** A box that stands out by its size, with larger text. A wide one is a bar as long as the row of boxes it is connected to. */
  scale?: Scale
  /** Marks that a person chose the position. The engine and the AI never move this node. */
  pinned?: boolean
}

export const scales = ['large', 'wide'] as const
export type Scale = (typeof scales)[number]

export interface EdgeRoute {
  /** The sides the arrow leaves from and arrives at */
  from: 'l' | 'r' | 't' | 'b'
  to: 'l' | 'r' | 't' | 'b'
  /** Where it bends. Horizontal and vertical alternate, as distances from the midpoint between the two shapes. */
  via: number[]
}
/** The point on the line that holds the label (0 to 1), and the distance from there to the middle of the label */
export interface LabelSpot {
  t: number
  dx: number
  dy: number
}

export interface Edge extends Omit<Look, 'fill' | 'corners' | 'size'> {
  id: string
  /** The id of a node or a group */
  from: string
  to: string
  label?: string
  dashed?: boolean
  emphasis?: boolean
  /** Order in a sequence. Used only for comparison. */
  step?: number
  /** A path moved by a person. Without it, the engine finds one. */
  route?: EdgeRoute
  /** The sides that a person attached the ends to. The engine still finds the path between them. */
  sides?: Sides
  /** The position of a label moved by a person */
  labelAt?: LabelSpot
}

/** For each end, the side of the shape it is attached to. An end that is missing goes where the engine puts it. */
export type Sides = Partial<Pick<EdgeRoute, 'from' | 'to'>>
export const sidesOf = (from: Sides['from'], to: Sides['to']): Sides | null => (from || to ? { ...(from && { from }), ...(to && { to }) } : null)

/** A boundary around other things, such as a region, a VPC or a cluster. It is as large as what is inside, or larger if a person drew it so. */
export interface Group {
  id: string
  label: string
  /** Small text under the title, such as an address range. */
  note?: string
  icon?: string
  parent?: string
  /** A group with its own structure is a section, laid out separately on the same canvas. */
  template?: string
  /** Folded, so it shows as a single card. */
  folded?: boolean
  emphasis?: boolean
  fill?: string
  /** Color of the border, which also makes it show */
  stroke?: string
  /** The border. Without it, only the background shows the boundary. */
  line?: Look['line']
  /** The area that a person drew. It stays even with nothing inside, and grows with its contents. */
  box?: { x: number; y: number; w: number; h: number }
  /** Boxes in different groups that are one thing, such as the servers of one scaling group in two zones. This group is only an outline around them: they stay in their own groups, and it never moves anything. */
  around?: string[]
  /** The section flows downward. */
  down?: boolean
}

/** A zone touched by a person. Until then a zone is not stored but computed from the nodes inside. The id is that of the template's zone, and inside a section it is `section--zone`. */
export interface ZoneFrame extends Look {
  id: string
  title?: string
  x?: number
  y?: number
  w?: number
  h?: number
  /** A removed zone */
  hidden?: boolean
}

export interface Meta {
  title: string
  template: string
  theme: string
  /** The language of text the engine writes into the diagram (zone titles). It is separate from the interface language of the viewer. */
  lang: Lang
  /** Marks that a person chose the structure. The AI does not change it. */
  chosen?: boolean
  /** The flow runs downward. The layout engine picks the direction that appears larger on screen and records it. */
  down?: boolean
  /** Everyone in the pictures of people, with the number of their look */
  cast?: Record<string, number>
}

export interface Doc {
  meta: Meta
  nodes: Record<string, Node>
  edges: Record<string, Edge>
  groups: Record<string, Group>
  zones: Record<string, ZoneFrame>
}

export type Actor = {
  kind: 'human' | 'agent'
  id: string
  name: string
  /** The person who called the AI in the built-in chat. Only they can undo its changes. */
  onBehalfOf?: string
}

type Table = 'nodes' | 'edges' | 'groups' | 'zones'
type Item = Node | Edge | Group | ZoneFrame
type Fields = Record<string, unknown>

/** A change per property. null in merge means the property is removed. */
export type Patch =
  | { op: 'put'; table: Table; id: string; value: Item }
  | { op: 'merge'; table: Table; id: string; value: Fields }
  | { op: 'delete'; table: Table; id: string }
  | { op: 'meta'; value: Partial<Meta> }

export const NODE_W = 176
export const NODE_H = 72

export const emptyDoc = (meta: Partial<Meta> = {}): Doc => ({
  meta: { title: 'Untitled', template: 'free', theme: 'clean', lang: 'en', ...meta },
  nodes: {},
  edges: {},
  groups: {},
  zones: {},
})

/** Whether nothing is drawn yet. A group that lost its boxes cannot be seen, unless a person drew it as an area. */
export const isBlank = ({ nodes, groups }: Pick<Doc, 'nodes' | 'groups'>) => !Object.keys(nodes).length && !Object.values(groups).some((g) => g.box)

/** Nodes from bottom to top */
export const stacked = (doc: Doc): Node[] => {
  const nodes = Object.values(doc.nodes)
  return nodes.some((n) => n.z) ? nodes.sort((a, b) => (a.z ?? 0) - (b.z ?? 0)) : nodes
}

/** Whether the box is a card with a large picture of people above its name. A box too small for that shows it as an icon next to the name. */
export const isPicture = (n: Pick<Node, 'icon' | 'shape' | 'columns' | 'set' | 'w' | 'h'>) =>
  Boolean(n.icon?.startsWith('people:')) && (n.w ?? 160) >= 56 && (n.h ?? 188) >= 108 && (n.shape ?? 'rect') === 'rect' && !n.columns && !n.set

/** Ids of the icons used in the diagram */
export const iconsOf = (doc: Doc) => new Set([...Object.values(doc.nodes), ...Object.values(doc.groups)].flatMap((x) => x.icon ?? []))

const mergeFields = <T extends object>(target: T, fields: Fields): T => {
  const next = { ...target } as Fields
  for (const [key, value] of Object.entries(fields)) {
    if (value === null || value === undefined) delete next[key]
    else next[key] = value
  }
  return next as T
}

export function applyPatches(doc: Doc, patches: Patch[]): Doc {
  if (patches.length === 0) return doc
  const next: Doc = { meta: doc.meta, nodes: { ...doc.nodes }, edges: { ...doc.edges }, groups: { ...doc.groups }, zones: { ...doc.zones } }
  for (const patch of patches) {
    if (patch.op === 'meta') {
      next.meta = mergeFields(next.meta, patch.value)
      continue
    }
    const table = next[patch.table] as Record<string, Item>
    if (patch.op === 'put') table[patch.id] = patch.value
    else if (patch.op === 'delete') delete table[patch.id]
    else {
      // A change to something another person already removed is silently dropped. It is not brought back in half.
      const current = table[patch.id]
      if (current) table[patch.id] = mergeFields(current, patch.value)
    }
  }
  return next
}

function changedFields(before: object, after: object): Fields {
  const a = before as Fields
  const b = after as Fields
  const out: Fields = {}
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    // A list that was written again with the same contents is not a change.
    if (a[key] !== b[key] && JSON.stringify(a[key]) !== JSON.stringify(b[key])) out[key] = b[key] ?? null
  }
  return out
}

export function diff(before: Doc, after: Doc): Patch[] {
  const patches: Patch[] = []
  if (before.meta !== after.meta) {
    const value = changedFields(before.meta, after.meta)
    if (Object.keys(value).length) patches.push({ op: 'meta', value: value as Partial<Meta> })
  }
  for (const table of ['groups', 'zones', 'nodes', 'edges'] as const) {
    const a = before[table]
    const b = after[table]
    if (a === b) continue
    for (const id of Object.keys(a)) if (!b[id]) patches.push({ op: 'delete', table, id })
    for (const [id, value] of Object.entries(b)) {
      const old = a[id]
      if (!old) patches.push({ op: 'put', table, id, value })
      else if (old !== value) {
        const fields = changedFields(old, value)
        if (Object.keys(fields).length) patches.push({ op: 'merge', table, id, value: fields })
      }
    }
  }
  return patches
}

/** Clears values that point to groups that no longer exist. */
const dropDanglingGroups = (doc: Doc): Doc => {
  const nodes = Object.values(doc.nodes).filter((n) => n.group && !doc.groups[n.group])
  const groups = Object.values(doc.groups).filter((g) => g.parent && !doc.groups[g.parent])
  if (!nodes.length && !groups.length) return doc
  return {
    ...doc,
    nodes: { ...doc.nodes, ...Object.fromEntries(nodes.map(({ group: _, ...n }) => [n.id, n])) },
    groups: { ...doc.groups, ...Object.fromEntries(groups.map(({ parent: _, ...g }) => [g.id, g])) },
  }
}

/** Whether an arrow can end at it: a node, or a group as a whole */
export const isEnd = (doc: Pick<Doc, 'nodes' | 'groups'>, id: string) => Boolean(doc.nodes[id] || doc.groups[id])

/** Takes boxes that are gone out of the outlines around them, and removes outlines that have none left. */
const dropDanglingOutlines = (doc: Doc): Doc => {
  const stale = Object.values(doc.groups).filter((g) => g.around?.some((id) => !doc.nodes[id]))
  if (!stale.length) return doc
  const groups = { ...doc.groups }
  for (const g of stale) {
    const around = g.around!.filter((id) => doc.nodes[id])
    if (around.length) groups[g.id] = { ...g, around }
    else delete groups[g.id]
  }
  return { ...doc, groups }
}

export const dropDanglingEdges = (all: Doc): Doc => {
  // Arrows can end at an outline, so those go first.
  const doc = dropDanglingOutlines(all)
  const edges = Object.values(doc.edges).filter((e) => isEnd(doc, e.from) && isEnd(doc, e.to))
  return edges.length === Object.keys(doc.edges).length ? doc : { ...doc, edges: Object.fromEntries(edges.map((e) => [e.id, e])) }
}

/**
 * Reverts the change from before to after in current.
 * Properties that someone else changed since then are left alone.
 */
export function revert(current: Doc, before: Doc, after: Doc): Doc {
  const patches: Patch[] = []
  for (const patch of diff(after, before)) {
    if (patch.op === 'put' || patch.op === 'delete') {
      patches.push(patch)
      continue
    }
    const now = patch.op === 'meta' ? current.meta : current[patch.table][patch.id]
    const then = patch.op === 'meta' ? after.meta : after[patch.table][patch.id]
    if (!now) continue
    const value = Object.fromEntries(Object.entries(patch.value).filter(([key]) => (now as unknown as Fields)[key] === (then as unknown as Fields)[key]))
    if (Object.keys(value).length) patches.push({ ...patch, value } as Patch)
  }
  return repair(applyPatches(current, patches))
}

/** Cleans up connections and groupings whose target is gone. */
export const repair = (doc: Doc) => dropDanglingGroups(dropDanglingEdges(doc))
