import type { Lang } from './locale.ts'

/** 문서는 불변이다. 바뀌지 않은 노드는 객체 동일성이 유지되므로 diff와 렌더 캐시가 이를 이용한다. */
export interface Node {
  id: string
  label: string
  x: number
  y: number
  zone?: string
  icon?: string
  emphasis?: boolean
  /** 사람이 자리를 정했다는 표시. 엔진과 AI는 이 노드를 옮기지 않는다. */
  pinned?: boolean
}

export interface Edge {
  id: string
  from: string
  to: string
  label?: string
  dashed?: boolean
  emphasis?: boolean
}

export interface Meta {
  title: string
  template: string
  theme: string
  /** 그림 안에 엔진이 써 넣는 글자(영역 제목)의 언어. 보는 사람의 화면 언어와는 별개다. */
  lang: Lang
}

export interface Doc {
  meta: Meta
  nodes: Record<string, Node>
  edges: Record<string, Edge>
}

export type Actor = {
  kind: 'human' | 'agent'
  id: string
  name: string
  /** 내장 채팅의 AI를 부른 사람. 그 사람만 AI의 변경을 취소할 수 있다. */
  onBehalfOf?: string
}

type Table = 'nodes' | 'edges'
type Fields = Record<string, unknown>

/** 속성 단위 변경. merge의 null은 해당 속성을 지운다는 뜻이다. */
export type Patch =
  | { op: 'put'; table: Table; id: string; value: Node | Edge }
  | { op: 'merge'; table: Table; id: string; value: Fields }
  | { op: 'delete'; table: Table; id: string }
  | { op: 'meta'; value: Partial<Meta> }

export const NODE_W = 176
export const NODE_H = 72

export const emptyDoc = (meta: Partial<Meta> = {}): Doc => ({
  meta: { title: 'Untitled', template: 'free', theme: 'clean', lang: 'en', ...meta },
  nodes: {},
  edges: {},
})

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
  const next: Doc = { meta: doc.meta, nodes: { ...doc.nodes }, edges: { ...doc.edges } }
  for (const patch of patches) {
    if (patch.op === 'meta') {
      next.meta = mergeFields(next.meta, patch.value)
      continue
    }
    const table = next[patch.table] as Record<string, Node | Edge>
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
  for (const table of ['nodes', 'edges'] as const) {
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

export const dropDanglingEdges = (doc: Doc): Doc => {
  const edges = Object.values(doc.edges).filter((e) => doc.nodes[e.from] && doc.nodes[e.to])
  return edges.length === Object.keys(doc.edges).length
    ? doc
    : { ...doc, edges: Object.fromEntries(edges.map((e) => [e.id, e])) }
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
    const value = Object.fromEntries(
      Object.entries(patch.value).filter(([key]) => (now as unknown as Fields)[key] === (then as unknown as Fields)[key]),
    )
    if (Object.keys(value).length) patches.push({ ...patch, value } as Patch)
  }
  return dropDanglingEdges(applyPatches(current, patches))
}
