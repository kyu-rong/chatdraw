import { GROUP, apart, groupBoxes, isInside } from '../geometry/boxes.ts'
import { boxOf, sizeOf } from '../geometry/geometry.ts'
import { NODE_H, NODE_W, type Doc } from '../model/model.ts'
import { tangle } from '../routing/router.ts'
import { flowOrder, neighbours, stack, type Link } from './flow.ts'
import { DOWN_GAP, MARGIN, STEP_X, STEP_Y, collides, nearestFree, withPositions, type Layout, type Point } from './spacing.ts'

/** 그룹이 겹겹이 있는 구조(클라우드, 플로우 차트) */

/** 그룹을 안쪽부터 배치해 하나의 덩어리로 만들고, 바깥에서는 그 덩어리를 노드처럼 다룬다. */
export function layoutGroup(doc: Doc, down: boolean, extra: number, group?: string): Layout {
  const nodes = Object.values(doc.nodes)
  const inner = new Map(
    Object.values(doc.groups)
      .filter((g) => g.parent === group && nodes.some((n) => isInside(doc, n, g.id)))
      .map((g) => [g.id, layoutGroup(doc, down, extra, g.id)] as const),
  )
  const own = nodes.filter((n) => n.group === group)
  const blocks = [...own.map((n) => ({ id: n.id, ...sizeOf(n) })), ...[...inner].map(([id, b]) => ({ id, w: b.w + GROUP.pad * 2, h: b.h + GROUP.head + GROUP.pad }))]
  const blockOf = (id: string) => {
    const node = doc.nodes[id]!
    return node.group === group ? id : [...inner.keys()].find((g) => isInside(doc, node, g))
  }
  const links = Object.values(doc.edges).flatMap((e): Link[] => {
    const [from, to] = [blockOf(e.from), blockOf(e.to)]
    return from && to && from !== to ? [[from, to]] : []
  })
  if (!blocks.length) return { at: new Map(), w: 0, h: 0 }
  const { at, w, h } = stack(blocks, links, down, extra)
  const out = new Map<string, Point>()
  for (const [id, p] of at) {
    const block = inner.get(id)
    if (block) for (const [child, q] of block.at) out.set(child, { x: p.x + GROUP.pad + q.x, y: p.y + GROUP.head + q.y })
    else out.set(id, p)
  }
  // 그룹 안의 노드와 이어진 바깥 노드는, 그룹의 가운데가 아니라 그 노드와 나란히 놓는다. 여럿과 이어졌으면 조금만 옮기면 되는 쪽에 맞춘다.
  const [side, span] = down ? (['x', 'w'] as const) : (['y', 'h'] as const)
  for (const n of own) {
    const partners = [...new Set(neighbours(doc, n.id).before.concat(neighbours(doc, n.id).after))]
    if (!partners.length || partners.some((id) => !out.has(id) || doc.nodes[id]!.group === group)) continue
    const size = sizeOf(n)
    const now = out.get(n.id)!
    const spot = partners.map((id) => out.get(id)![side] + (sizeOf(doc.nodes[id]!)[span] - size[span]) / 2).reduce((a, b) => (Math.abs(b - now[side]) < Math.abs(a - now[side]) ? b : a))
    if (partners.length > 1 && Math.abs(spot - now[side]) > 64) continue
    const want = { ...now, [side]: spot }
    const clear = blocks.every((b) => b.id === n.id || apart({ ...want, ...size }, { ...at.get(b.id)!, w: b.w + MARGIN, h: b.h + MARGIN }))
    if (clear) out.set(n.id, want)
  }
  return { at: out, w, h }
}

/**
 * 사람이 손댄 그림에 노드를 더한다. 연결된 노드 가까이에서, 어떤 그룹과도 어긋나지 않는 빈자리를 찾는다.
 * 붙어 있는 두 노드 사이에 끼우면 뒤 노드의 자리를 차지하고, 뒤 노드의 자리를 다시 찾는다. 그러지 않으면 화살표가 거꾸로 돌아간다.
 */
export function arrangeNear(doc: Doc, targets: string[]): Doc {
  const placed = new Set(Object.keys(doc.nodes).filter((id) => !targets.includes(id)))
  const steps = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]
  const queue = flowOrder(doc, targets)
  /** 밀려난 노드 → 그 자리를 차지한 노드 */
  const pushed = new Map<string, string>()
  const [along, step] = doc.meta.down ? (['y', NODE_H] as const) : (['x', NODE_W] as const)
  for (let id = queue.shift(); id; id = queue.shift()) {
    const node = doc.nodes[id]!
    const { w, h } = sizeOf(node)
    const settled = { ...doc, nodes: Object.fromEntries([...placed].map((n) => [n, doc.nodes[n]!])) }
    const others = Object.values(settled.nodes)
    const { before, after } = neighbours(doc, id)
    const prev = pushed.get(id) ?? before.find((n) => placed.has(n))
    const near = prev ?? after.find((n) => placed.has(n)) ?? others.find((n) => n.group === node.group)?.id ?? others[0]?.id
    const anchor = near ? boxOf(doc.nodes[near]!) : { x: 0, y: 0, w: NODE_W, h: NODE_H }
    const ahead = !near ? 0 : near === prev || !after.includes(near) ? 1 : -1
    const origin = doc.meta.down
      ? { x: anchor.x + (anchor.w - w) / 2, y: ahead > 0 ? anchor.y + anchor.h + DOWN_GAP : anchor.y + ahead * (h + DOWN_GAP) }
      : { x: ahead > 0 ? anchor.x + anchor.w + STEP_X - NODE_W : anchor.x + ahead * STEP_X, y: anchor.y + (anchor.h - h) / 2 }
    const spots = steps.flatMap((i) => steps.map((j) => ({ x: origin.x + i * STEP_X, y: origin.y + j * STEP_Y, far: Math.abs(i) * 1.5 + Math.abs(j) }))).sort((a, b) => a.far - b.far)
    const fits = (p: Point, rest = settled.nodes) => {
      if (collides(p, Object.values(rest), { w, h })) return false
      const next = { ...settled, nodes: { ...rest, [node.id]: { ...node, ...p } } }
      const boxes = groupBoxes(next)
      const related = (a: string, b: string) => {
        for (let g: string | undefined = a; g; g = doc.groups[g]?.parent) if (g === b) return true
        return false
      }
      return [...boxes].every(
        ([group, box]) =>
          Object.values(next.nodes).every((n) => isInside(doc, n, group) || apart(boxOf(n), box)) && [...boxes].every(([g, b]) => related(g, group) || related(group, g) || apart(b, box)),
      )
    }
    const following =
      prev &&
      after
        .map((n) => doc.nodes[n]!)
        .find((n) => {
          const gap = n[along] - anchor[along] - (doc.meta.down ? anchor.h : anchor.w)
          return placed.has(n.id) && !n.pinned && !pushed.has(n.id) && gap >= 0 && gap < step + MARGIN * 2
        })
    if (following) {
      const { [following.id]: _, ...rest } = settled.nodes
      const was = boxOf(following)
      const spot = doc.meta.down ? { x: was.x + (was.w - w) / 2, y: was.y } : { x: was.x, y: was.y + (was.h - h) / 2 }
      if (fits(spot, rest)) {
        doc = withPositions(doc, new Map([[id, spot]]))
        placed.add(id)
        placed.delete(following.id)
        pushed.set(following.id, id)
        queue.unshift(following.id)
        continue
      }
    }
    // 밀려난 노드는 원래 있던 선과 얽히기 쉬우므로, 가까운 자리 몇 곳을 견줘 본다.
    const mess = (p: Point) => tangle(withPositions(doc, new Map([[node.id, p]])))
    const options = pushed.has(id)
      ? spots
          .filter((p) => fits(p))
          .slice(0, 4)
          .map((p) => ({ p, mess: mess(p) }))
      : []
    const { x, y } = options.sort((a, b) => a.mess - b.mess)[0]?.p ?? spots.find((p) => fits(p)) ?? nearestFree(origin, 'y', others)
    doc = withPositions(doc, new Map([[id, { x, y }]]))
    placed.add(id)
  }
  return doc
}
