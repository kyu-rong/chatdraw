import { z } from 'zod'
import type { Lang } from './locale.ts'

export const shapes = ['rect', 'pill', 'ellipse', 'diamond', 'text'] as const
export type ShapeName = (typeof shapes)[number]

/** 사람이 직접 꾸민 모양. 정하지 않은 것은 테마를 따른다. 색은 이름이나 #rrggbb로 적고, 이름은 테마의 색으로 풀린다. */
export interface Look {
  stroke?: string
  /** none이면 비어 있어 뒤가 보인다. */
  fill?: string
  weight?: 1 | 2 | 3
  line?: 'solid' | 'dashed' | 'dotted'
  /** 손으로 그은 듯한 정도 */
  rough?: 0 | 1 | 2
  corners?: 'sharp' | 'round'
  /** 0에서 100 */
  opacity?: number
  /** 테두리 없는 글자의 크기 */
  size?: number
  /** 화살촉이 있는 쪽 */
  heads?: 'none' | 'end' | 'both'
  /** 테이블 사이의 관계. 화살촉 대신 양 끝에 하나인지 여럿인지 그린다. */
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
/** 대상마다 꾸밀 수 있는 것이 다르다. */
export const lookKeys = {
  shape: ['stroke', 'fill', 'weight', 'line', 'rough', 'corners', 'opacity'],
  text: ['stroke', 'size', 'opacity'],
  edge: ['stroke', 'weight', 'line', 'rough', 'heads', 'relation', 'opacity'],
} satisfies Record<string, (keyof Look)[]>
export const kindOf = (item: { id?: string; from?: string; shape?: ShapeName }): keyof typeof lookKeys => (item.from ? 'edge' : item.shape === 'text' ? 'text' : 'shape')
/** 여는 순간 스크립트가 실행되는 주소를 막는다. */
export const linkSchema = z
  .string()
  .max(2000)
  .regex(/^https?:\/\/\S+$/i)

/** 문서는 불변이다. 바뀌지 않은 노드는 객체 동일성이 유지되므로 diff와 렌더 캐시가 이를 이용한다. */
export interface Node extends Look {
  id: string
  label: string
  /** 이름 아래에 작게 쓰는 설명. 역할이나 기술 이름을 담는다. */
  note?: string
  /** DB 테이블의 컬럼. 한 줄은 "user_id bigint FK"처럼 적는다. */
  columns?: string[]
  x: number
  y: number
  w?: number
  h?: number
  shape?: ShapeName
  /** 시계 방향으로 돌린 각도(도) */
  angle?: number
  /** 겹쳤을 때의 순서. 클수록 위에 있다. */
  z?: number
  link?: string
  zone?: string
  /** 이 노드를 감싸는 가장 안쪽 그룹 */
  group?: string
  /** 벤 다이어그램의 원. 값은 이름을 쓰는 쪽이다. 가운데는 겹치는 자리라 비워 둔다. */
  set?: 'top' | 'bottom'
  /** 이 항목이 속한 원의 id. 둘 이상이면 겹치는 곳에 놓인다. */
  in?: string[]
  icon?: string
  emphasis?: boolean
  /** 사람이 자리를 정했다는 표시. 엔진과 AI는 이 노드를 옮기지 않는다. */
  pinned?: boolean
}

export interface EdgeRoute {
  /** 선이 나가는 변과 들어오는 변 */
  from: 'l' | 'r' | 't' | 'b'
  to: 'l' | 'r' | 't' | 'b'
  /** 꺾이는 자리. 가로와 세로가 번갈아 나오며, 두 도형의 가운데에서 잰 거리이다. */
  via: number[]
}
/** 이름을 매단 선 위의 점(0에서 1)과, 거기서 이름의 가운데까지의 거리 */
export interface LabelSpot {
  t: number
  dx: number
  dy: number
}

export interface Edge extends Omit<Look, 'fill' | 'corners' | 'size'> {
  id: string
  from: string
  to: string
  label?: string
  dashed?: boolean
  emphasis?: boolean
  /** 시퀀스에서의 순서. 크기 비교에만 쓴다. */
  step?: number
  /** 사람이 옮긴 경로. 없으면 엔진이 길을 찾는다. */
  route?: EdgeRoute
  /** 사람이 옮긴 이름의 자리 */
  labelAt?: LabelSpot
}

/** 리전, VPC, 클러스터처럼 다른 것을 감싸는 경계. 크기는 저장하지 않고 안에 든 노드에서 계산한다. */
export interface Group {
  id: string
  label: string
  /** 제목 아래의 설명. 벤 다이어그램에서만 쓴다. */
  note?: string
  icon?: string
  parent?: string
  /** 구조를 가진 그룹은 한 장 안에서 따로 배치되는 구역이다. */
  template?: string
  /** 접어서 카드 한 장으로 보인다. */
  folded?: boolean
  /** 구역의 흐름이 아래로 간다. */
  down?: boolean
}

/** 사람이 손댄 영역. 손대기 전의 영역은 저장하지 않고 안에 든 노드에서 계산한다. id는 템플릿의 영역 id이고, 구역 안에서는 `구역--영역`이다. */
export interface ZoneFrame extends Look {
  id: string
  title?: string
  x?: number
  y?: number
  w?: number
  h?: number
  /** 지운 영역 */
  hidden?: boolean
}

export interface Meta {
  title: string
  template: string
  theme: string
  /** 그림 안에 엔진이 써 넣는 글자(영역 제목)의 언어. 보는 사람의 화면 언어와는 별개다. */
  lang: Lang
  /** 사람이 구조를 직접 골랐다는 표시. AI는 이 구조를 바꾸지 않는다. */
  chosen?: boolean
  /** 흐름이 아래로 간다. 배치 엔진이 화면에 더 크게 보이는 방향을 골라 기록한다. */
  down?: boolean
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
  /** 내장 채팅의 AI를 부른 사람. 그 사람만 AI의 변경을 취소할 수 있다. */
  onBehalfOf?: string
}

type Table = 'nodes' | 'edges' | 'groups' | 'zones'
type Item = Node | Edge | Group | ZoneFrame
type Fields = Record<string, unknown>

/** 속성 단위 변경. merge의 null은 해당 속성을 지운다는 뜻이다. */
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

/** 아래에 있는 것부터 늘어놓은 노드 */
export const stacked = (doc: Doc): Node[] => {
  const nodes = Object.values(doc.nodes)
  return nodes.some((n) => n.z) ? nodes.sort((a, b) => (a.z ?? 0) - (b.z ?? 0)) : nodes
}

/** 그림에 쓰인 아이콘의 id */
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
      // 다른 사람이 먼저 지운 대상에 대한 변경은 조용히 버린다. 반쪽짜리로 되살리지 않는다.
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
    if (a[key] !== b[key]) out[key] = b[key] ?? null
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

/** 사라진 그룹을 가리키는 값을 지운다. */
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

export const dropDanglingEdges = (doc: Doc): Doc => {
  const edges = Object.values(doc.edges).filter((e) => doc.nodes[e.from] && doc.nodes[e.to])
  return edges.length === Object.keys(doc.edges).length ? doc : { ...doc, edges: Object.fromEntries(edges.map((e) => [e.id, e])) }
}

/**
 * before → after 변경을 current에서 되돌린다.
 * 그 뒤에 다른 사람이 다시 고친 속성은 건드리지 않는다.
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

/** 가리키는 대상이 사라진 연결과 묶음을 정리한다. */
export const repair = (doc: Doc) => dropDanglingGroups(dropDanglingEdges(doc))
