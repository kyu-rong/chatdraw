import { NODE_H, NODE_W, type Doc } from '../model/model.ts'
import { DOWN_GAP, STEP_X, STEP_Y, type Point } from './spacing.ts'

/** 연결에서 앞뒤 순서를 읽고 겹치지 않게 쌓는다. */

export const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

export function neighbours(doc: Doc, id: string) {
  const before: string[] = []
  const after: string[] = []
  for (const e of Object.values(doc.edges)) {
    if (e.to === id && e.from !== id) before.push(e.from)
    if (e.from === id && e.to !== id) after.push(e.to)
  }
  return { before, after }
}

/** 선행 노드가 먼저 오도록 정렬한다. 순환이 있으면 처음 만난 순서를 따른다. */
export function flowOrder(doc: Doc, ids: string[]): string[] {
  const wanted = new Set(ids)
  const seen = new Set<string>()
  const out: string[] = []
  const visit = (id: string) => {
    if (!wanted.has(id) || seen.has(id)) return
    seen.add(id)
    for (const prev of neighbours(doc, id).before) visit(prev)
    out.push(id)
  }
  ids.forEach(visit)
  return out
}

export type Link = [from: string, to: string]

/** 되돌아가는 연결을 뺀다. 순환이 생기면 먼저 적힌 연결이 흐름을 정하고, 나중 것을 응답으로 본다. */
function forward(all: Link[]): Link[] {
  const next = new Map<string, string[]>()
  const reaches = (from: string, to: string, seen = new Set<string>()): boolean => from === to || (next.get(from) ?? []).some((id) => !seen.has(id) && (seen.add(id), reaches(id, to, seen)))
  return all.filter(([from, to]) => {
    if (reaches(to, from)) return false
    next.set(from, [...(next.get(from) ?? []), to])
    return true
  })
}

/** 흐름에서 몇 번째 열에 놓일지 정한다. step은 연결 하나가 차지하는 열의 수다. */
export function columnsOf(ids: string[], all: Link[], step: (link: Link) => number = () => 1): Map<string, number> {
  const links = forward(all)
  const rank = new Map<string, number>()
  const visit = (id: string): number => {
    if (!rank.has(id)) rank.set(id, Math.max(0, ...links.filter(([, to]) => to === id).map((l) => visit(l[0]) + step(l))))
    return rank.get(id)!
  }
  ids.forEach(visit)
  // 들어오는 선이 없는 노드는 맨 앞이 아니라 자신이 쓰이는 곳 바로 앞에 둔다.
  for (const id of ids) {
    const next = links.filter(([from]) => from === id)
    if (next.length && !links.some(([, to]) => to === id)) rank.set(id, Math.min(...next.map((l) => rank.get(l[1])! - step(l))))
  }
  return rank
}

interface Block {
  id: string
  w: number
  h: number
}

/** 크기가 다른 덩어리들을 열로 나누고, 연결된 것끼리 높이가 비슷해지도록 쌓는다. */
export function stack(input: Block[], links: Link[], down: boolean, extra: number) {
  // 아래로 흐르는 배치는 가로와 세로를 바꿔 같은 계산을 한 뒤 되돌린다.
  const blocks = down ? input.map((b) => ({ id: b.id, w: b.h, h: b.w })) : input
  const between = down ? DOWN_GAP + extra / 2 : STEP_X - NODE_W + extra
  const rank = columnsOf(
    blocks.map((b) => b.id),
    links,
  )
  const columns = [...Map.groupBy(blocks, (b) => rank.get(b.id)!)].sort((a, b) => a[0] - b[0]).map(([, column]) => column)
  const gap = STEP_Y - NODE_H + (down ? extra : extra / 2)
  const mid = new Map<string, number>()
  for (const column of columns) {
    let y = -(column.reduce((sum, b) => sum + b.h + gap, -gap) / 2)
    for (const b of column) (mid.set(b.id, y + b.h / 2), (y += b.h + gap))
  }
  const column = new Map(columns.flatMap((c, i) => c.map((b) => [b.id, i] as const)))
  for (let sweep = 0; sweep < 8; sweep++) {
    for (const blocks of sweep % 2 ? columns.toReversed() : columns) {
      const want = new Map(
        blocks.map((b) => {
          const linked = links.flatMap(([from, to]) => (from === b.id ? [to] : to === b.id ? [from] : [])).filter((id) => column.get(id) !== column.get(b.id))
          return [b.id, linked.length ? mean(linked.map((id) => mid.get(id)!)) : mid.get(b.id)!]
        }),
      )
      blocks.sort((a, b) => want.get(a.id)! - want.get(b.id)!)
      let floor = -Infinity
      for (const b of blocks) {
        mid.set(b.id, Math.max(want.get(b.id)!, floor + b.h / 2))
        floor = mid.get(b.id)! + b.h / 2 + gap
      }
      const shift = mean(blocks.map((b) => want.get(b.id)! - mid.get(b.id)!))
      for (const b of blocks) mid.set(b.id, mid.get(b.id)! + shift)
    }
  }
  // 조금 어긋난 상자는 앞 상자와 줄을 맞춘다. 화살표가 짧게 꺾이지 않는다. 그러려고 옆 상자와는 조금 더 붙어도 된다.
  const tight = gap * 0.6
  columns.forEach((blocks, i) =>
    blocks.forEach((b, k) => {
      const [above, below] = [blocks[k - 1], blocks[k + 1]]
      const near = links
        .flatMap(([from, to]) => (from === b.id ? [to] : to === b.id ? [from] : []))
        .filter((id) => column.get(id)! < i)
        .map((id) => mid.get(id)!)
        .sort((p, q) => Math.abs(p - mid.get(b.id)!) - Math.abs(q - mid.get(b.id)!))[0]
      if (near === undefined || Math.abs(near - mid.get(b.id)!) > 32) return
      if (above && near - mid.get(above.id)! < (above.h + b.h) / 2 + tight) return
      if (below && mid.get(below.id)! - near < (below.h + b.h) / 2 + tight) return
      mid.set(b.id, near)
    }),
  )
  const at = new Map<string, Point>()
  let x = 0
  for (const blocks of columns) {
    const w = Math.max(...blocks.map((b) => b.w))
    for (const b of blocks) at.set(b.id, { x: x + (w - b.w) / 2, y: mid.get(b.id)! - b.h / 2 })
    x += w + between
  }
  const top = Math.min(...[...at.values()].map((p) => p.y))
  for (const p of at.values()) p.y = Math.round(p.y - top)
  const [w, h] = [x - between, Math.max(...blocks.map((b) => at.get(b.id)!.y + b.h))]
  if (!down) return { at, w, h }
  return { at: new Map([...at].map(([id, p]) => [id, { x: p.y, y: p.x }])), w: h, h: w }
}
