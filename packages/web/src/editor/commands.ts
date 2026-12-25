import { boxOf, insideNode, sectionOf, sizeOf, standIn, type Command, type Look, type Node } from '@any-draw/core'
import { cloneOf } from './clip.ts'
import type { Gesture } from './gesture.ts'
import { FIRST_COLUMNS, PRESET, boxy, hollow, lookOf, middle, newTable, touching, zoneOf } from './shapes.ts'
import type { Targets } from './targets.ts'

/** 하던 동작을 명령으로 옮긴다. 미리보기와 실제 반영이 같은 명령을 쓴다. */
export function commandsFor(at: Targets, look: Look, g: Gesture | undefined, final: boolean): Command[] {
  if (g?.kind === 'draw' && g.box) return [{ type: 'draw_node', id: g.id, label: '', shape: g.shape, ...look, ...(g.shape === 'rect' && newTable(at.doc)), ...g.box }]
  if (g?.kind === 'turn' && g.angle !== undefined) return [{ type: 'resize_node', id: g.node.id, x: g.node.x, y: g.node.y, ...sizeOf(g.node), angle: g.angle }]
  if (g?.kind === 'resize' && g.next) {
    const { frame: f, next } = g
    if (g.zone) return [{ type: 'set_zone', id: g.zone, box: { x: next.x, y: next.y, w: next.w, h: next.h } }]
    if (g.nodes.length === 1) return [{ type: 'resize_node', id: g.nodes[0]!.id, x: next.x, y: next.y, w: next.w, h: next.h }]
    const [kx, ky] = [next.w / f.w, next.h / f.h]
    return g.nodes.map((n) => {
      const size = sizeOf(n)
      // 옆으로 누운 도형은 가로와 세로가 바뀌어 있다.
      const [w, h] = (n.angle ?? 0) % 180 ? [size.w * ky, size.h * kx] : [size.w * kx, size.h * ky]
      const c = { x: next.x + (n.x + size.w / 2 - f.x) * kx, y: next.y + (n.y + size.h / 2 - f.y) * ky }
      return { type: 'resize_node', id: n.id, x: Math.round(c.x - w / 2), y: Math.round(c.y - h / 2), w: Math.max(8, Math.round(w)), h: Math.max(8, Math.round(h)) }
    })
  }
  if (g?.kind === 'connect')
    return g.over
      ? [
          { type: 'connect', id: g.id, from: g.from, to: g.over },
          { type: 'style', id: g.id, ...look },
        ]
      : []
  if (g?.kind === 'rewire') {
    if (g.over) return g.over === g.edge[g.end] ? [] : [{ type: 'update_edge', id: g.edge.id, [g.end]: g.over }]
    return final ? [] : [{ type: 'remove', id: g.edge.id }]
  }
  if (g?.kind === 'bend') return g.next ? [{ type: 'bend_edge', id: g.on.edge.id, ...g.next }] : []
  if (g?.kind === 'erase') return final ? removalOf(at, g.ids) : [...g.ids].flatMap((id): Command[] => (at.doc.groups[id] ? [] : [{ type: 'style', id, opacity: 20 }]))
  if (g?.kind === 'grow') return branches(at, g, final)
  if (g?.kind === 'order') return g.after === undefined ? [] : [{ type: 'update_edge', id: g.edge.id, after: g.after }]
  if (g?.kind !== 'move' || !g.by) return []
  const { by } = g
  if (g.copy) return cloneOf(g, by, g.ids, at.doc)
  const zones = g.zones.map(({ id, box }): Command => ({ type: 'set_zone', id: zoneOf(id)!, box: { ...box, x: Math.round(box.x + by.x), y: Math.round(box.y + by.y) } }))
  // 구역에 속한 것은 빈 곳에 놓아도 그 구역에 남는다. 그래야 옮긴 뒤에도 같은 그림으로 배치된다.
  const homeOf = (n: Node) => g.into ?? sectionOf(at.doc, n)
  return zones.concat(
    g.nodes.flatMap((n): Command[] => [
      { type: 'move_node', id: n.id, x: Math.round(n.x + by.x), y: Math.round(n.y + by.y) },
      // 끄는 동안에는 소속을 바꾸지 않는다. 테두리가 마우스를 따라 출렁이지 않게 하기 위해서다.
      ...(final && g.boxes.length && !g.whole && n.group !== homeOf(n) ? [{ type: 'update_node', id: n.id, group: homeOf(n) ?? null } as Command] : []),
    ]),
  )
}

/** 도형을 지우면 선도 함께 사라지므로 선부터 지운다. 카드는 한 덩어리로 보이므로 안에 든 것까지 지운다. */
export function removalOf(at: Targets, picked: Iterable<string>): Command[] {
  const { edges, groups } = at.doc
  const ids = [...picked].flatMap((id) => (groups[id]?.folded ? [...at.nodesIn([id]).map((n) => n.id), ...Object.keys(groups).filter((g) => g !== id && standIn(at.doc, g) === id), id] : [id]))
  return ids.sort((a, b) => Number(Boolean(edges[b])) - Number(Boolean(edges[a]))).map((id) => (zoneOf(id) ? { type: 'set_zone', id: zoneOf(id)!, hidden: true } : { type: 'remove', id }))
}

/** 고른 도형 옆에 같은 모양을 나란히 만들어 잇는 명령. 다른 도형과 겹치지 않는 자리를 찾는다. */
function branches(at: Targets, { from, way: [dx, dy], ids }: Gesture & { kind: 'grow' }, final: boolean): Command[] {
  const shape = boxy(from)
  const size = from.shape === 'text' ? PRESET.rect : sizeOf(from)
  const [b, c] = [boxOf(from), middle(boxOf(from))]
  const [stepX, stepY] = [size.w + 32, size.h + 32]
  const others = Object.values(at.shown.nodes)
    .filter((n) => !hollow(n) || !insideNode(n, [c.x, c.y]) || n.id === from.id)
    .map(boxOf)
  const spots = (shift: number) =>
    ids.map((_, i) => {
      const aside = i - (ids.length - 1) / 2 + shift
      const x = dx ? c.x + dx * (b.w / 2 + 96 + size.w / 2) : c.x + aside * stepX
      const y = dy ? c.y + dy * (b.h / 2 + 64 + size.h / 2) : c.y + aside * stepY
      return { x: Math.round(x - size.w / 2), y: Math.round(y - size.h / 2) }
    })
  let place = spots(0)
  for (let i = 1; place.some((p) => others.some((o) => touching({ ...p, ...size }, o, 8))); i++) place = spots(i % 2 ? (i + 1) / 2 : -i / 2)
  const faint = final ? {} : { opacity: 40 }
  return ids.flatMap(({ node, edge }, i): Command[] => [
    {
      type: 'draw_node',
      id: node,
      label: '',
      shape,
      ...(from.columns && { columns: FIRST_COLUMNS }),
      ...lookOf(from),
      ...faint,
      ...place[i]!,
      w: size.w,
      h: size.h,
      ...(from.group && { group: from.group }),
    },
    { type: 'connect', id: edge, from: from.id, to: node },
    ...(final ? [] : [{ type: 'style', id: edge, ...faint } as Command]),
  ])
}
