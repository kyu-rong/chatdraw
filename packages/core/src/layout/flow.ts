import { NODE_H, NODE_W, type Doc } from '../model/model.ts'
import { DOWN_GAP, STEP_X, STEP_Y, type Point } from './spacing.ts'

/** Reads the order from the connections and stacks blocks without overlap. */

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

/** Sorts so that predecessors come first. In a cycle, it follows the order in which nodes were met. */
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

/** Removes connections that go back. In a cycle, the connection written first sets the flow and the later one counts as a response. */
function forward(all: Link[]): Link[] {
  const next = new Map<string, string[]>()
  const reaches = (from: string, to: string, seen = new Set<string>()): boolean => from === to || (next.get(from) ?? []).some((id) => !seen.has(id) && (seen.add(id), reaches(id, to, seen)))
  return all.filter(([from, to]) => {
    if (reaches(to, from)) return false
    next.set(from, [...(next.get(from) ?? []), to])
    return true
  })
}

/** Decides which column of the flow each node goes in. step is the number of columns one connection takes. */
export function columnsOf(ids: string[], all: Link[], step: (link: Link) => number = () => 1): Map<string, number> {
  const links = forward(all)
  const rank = new Map<string, number>()
  const visit = (id: string): number => {
    if (!rank.has(id)) rank.set(id, Math.max(0, ...links.filter(([, to]) => to === id).map((l) => visit(l[0]) + step(l))))
    return rank.get(id)!
  }
  ids.forEach(visit)
  // A node with no incoming arrow goes right before the place it is used, not at the very front.
  for (const id of ids) {
    const next = links.filter(([from]) => from === id)
    if (next.length && !links.some(([, to]) => to === id)) rank.set(id, Math.min(...next.map((l) => rank.get(l[1])! - step(l))))
  }
  return rank
}

export interface Block {
  id: string
  w: number
  h: number
}

/** Splits blocks of different sizes into columns and stacks them so that connected ones are at similar heights. order keeps blocks of one column in an order chosen earlier, and swept leaves out the last step. */
export function stack(input: Block[], links: Link[], down: boolean, extra: number, order?: Map<string, number>, swept = false) {
  // A downward layout swaps the axes, does the same calculation and swaps them back.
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
  /** Puts the blocks of a column level with those they are linked to, as far as they fit next to each other. */
  const level = (blocks: Block[], linkedTo: (b: Block) => string[], order?: Map<string, number>) => {
    const want = new Map(
      blocks.map((b) => {
        const linked = linkedTo(b)
        return [b.id, linked.length ? mean(linked.map((id) => mid.get(id)!)) : mid.get(b.id)!]
      }),
    )
    const by = order && blocks.every((b) => order.has(b.id)) ? order : want
    blocks.sort((a, b) => by.get(a.id)! - by.get(b.id)!)
    let floor = -Infinity
    for (const b of blocks) {
      mid.set(b.id, Math.max(want.get(b.id)!, floor + b.h / 2))
      floor = mid.get(b.id)! + b.h / 2 + gap
    }
    const shift = mean(blocks.map((b) => want.get(b.id)! - mid.get(b.id)!))
    for (const b of blocks) mid.set(b.id, mid.get(b.id)! + shift)
  }
  const partners = (id: string) => links.flatMap(([from, to]) => (from === id ? [to] : to === id ? [from] : [])).filter((other) => column.get(other) !== column.get(id))
  for (let sweep = 0; sweep < 8; sweep++) for (const blocks of sweep % 2 ? columns.toReversed() : columns) level(blocks, (b) => partners(b.id), order)
  // Those sweeps end between what comes before and after, which leaves a small step in every arrow of a chain.
  // So follow the flow once more, each block level with the ones right before it, and keep that if more arrows are straight.
  const straight = () => links.filter(([from, to]) => Math.abs(mid.get(from)! - mid.get(to)!) < 1).length
  const [before, was] = [new Map(mid), straight()]
  const now = new Map(columns.flatMap((c) => c.map((b, i) => [b.id, i] as const)))
  columns.forEach((blocks, i) =>
    level(
      blocks,
      (b) => {
        const earlier = partners(b.id).filter((id) => column.get(id)! < i)
        const last = Math.max(...earlier.map((id) => column.get(id)!))
        return earlier.filter((id) => column.get(id) === last)
      },
      now,
    ),
  )
  if (swept || straight() <= was) for (const [id, y] of before) mid.set(id, y)
  // Align an offset box with the one before it, so the arrow has no bend. For this it may sit a little closer to its neighbors.
  // One that several arrows lead to stays between them, unless it is only slightly off.
  const tight = gap * 0.6
  columns.forEach((blocks, i) =>
    blocks.forEach((b, k) => {
      const [above, below] = [blocks[k - 1], blocks[k + 1]]
      const earlier = [...new Set(partners(b.id).filter((id) => column.get(id)! < i))].map((id) => mid.get(id)!)
      const near = earlier.sort((p, q) => Math.abs(p - mid.get(b.id)!) - Math.abs(q - mid.get(b.id)!))[0]
      if (near === undefined || Math.abs(near - mid.get(b.id)!) > (earlier.length > 1 ? 32 : NODE_W / 2)) return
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
