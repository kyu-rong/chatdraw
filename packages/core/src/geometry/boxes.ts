import type { Doc, Group, Node } from '../model/model.ts'
import { sectionsOf, slice, zoneKey } from '../model/sections.ts'
import { templateOf } from '../model/templates.ts'
import { boxOf, type Box } from './geometry.ts'
import { sequenceBoxes } from './messages.ts'

/** 그룹과 영역의 테두리. 배치, 선 경로, 화면이 모두 이 계산을 쓰므로 어느 쪽에도 기대지 않는다. */

/** 그룹 테두리와 안쪽 내용 사이의 간격. head는 제목이 들어갈 위쪽 간격이다. */
export const GROUP = { pad: 24, head: 40 }

export const headOf = (group: Group) => GROUP.head + (group.note ? 20 : 0)

const ZONE_PAD = 28

const ZONE_HEAD = 30

export const apart = (a: Box, b: Box) => a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h

export const around = (boxes: Box[]): Box => {
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))]
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }
}

export const isInside = (doc: Doc, node: Node, group: string) => {
  for (let g = node.group; g; g = doc.groups[g]?.parent) if (g === group) return true
  return false
}

/** 그룹의 테두리를 안에 든 노드에서 계산한다. 바깥 그룹이 먼저 나온다. */
export function groupBoxes(doc: Doc): Map<string, Box> {
  const out = new Map<string, Box>()
  const visit = (group?: string): Box[] => {
    const own = Object.values(doc.nodes)
      .filter((n) => n.group === group)
      .map((n): Box => boxOf(n))
    for (const g of Object.values(doc.groups)) {
      if (g.parent !== group) continue
      // 접은 그룹을 대신하는 카드는 그룹이 차지하던 자리를 그대로 쓴다.
      const card = doc.nodes[g.id]
      if (card) {
        out.set(g.id, boxOf(card))
        own.push(boxOf(card))
        continue
      }
      const slot = { x: 0, y: 0, w: 0, h: 0 }
      out.set(g.id, slot)
      const inside = visit(g.id)
      if (g.template) {
        const part = slice(doc, g.id)
        inside.push(...zoneBoxes(part).values(), ...sequenceBoxes(part))
      }
      if (!inside.length) {
        out.delete(g.id)
        continue
      }
      const [x, y] = [Math.min(...inside.map((r) => r.x)) - GROUP.pad, Math.min(...inside.map((r) => r.y)) - headOf(g)]
      Object.assign(slot, { x, y, w: Math.max(...inside.map((r) => r.x + r.w)) + GROUP.pad - x, h: Math.max(...inside.map((r) => r.y + r.h)) + GROUP.pad - y })
      own.push(slot)
    }
    return own
  }
  if (Object.keys(doc.groups).length) visit()
  return out
}

/** 영역의 테두리. 사람이 자리를 정한 영역은 그대로 두고, 나머지는 안에 든 노드에서 계산한다. */
export function zoneBoxes(doc: Doc): Map<string, Box> {
  const sections = sectionsOf(doc)
  if (!sections.length) return zonesIn(doc)
  return new Map([undefined, ...sections.map((g) => g.id)].flatMap((key) => [...zonesIn(slice(doc, key))].map(([zone, box]) => [zoneKey(key, zone), box] as const)))
}

function zonesIn(doc: Doc): Map<string, Box> {
  const out = new Map<string, Box>()
  const template = templateOf(doc.meta.template)
  if (template.flow === 'free' || !template.zones.length) return out
  const columns = template.flow === 'columns' || doc.meta.down === true
  const zoned = Object.values(doc.nodes).filter((n) => n.zone)
  const reach = (n: Node) => {
    const b = boxOf(n)
    return (columns ? [b.x - ZONE_PAD, b.x + b.w + ZONE_PAD] : [b.y - ZONE_PAD, b.y + b.h + ZONE_PAD]) as [number, number]
  }
  // 사람이 다른 영역 쪽으로 옮긴 노드까지 감싸면 영역끼리 겹치므로 테두리 계산에서 뺀다.
  const strays = (n: Node) => {
    const [from, to] = reach(n)
    return zoned.some((o) => !o.pinned && o.zone !== n.zone && reach(o)[0] < to && reach(o)[1] > from)
  }
  const members = zoned.filter((n) => !n.pinned || !strays(n))
  const span = (nodes: Node[]) => {
    const b = nodes.map(boxOf)
    return {
      x0: Math.min(...b.map((n) => n.x)) - ZONE_PAD,
      x1: Math.max(...b.map((n) => n.x + n.w)) + ZONE_PAD,
      y0: Math.min(...b.map((n) => n.y)) - ZONE_PAD - ZONE_HEAD / 2,
      y1: Math.max(...b.map((n) => n.y + n.h)) + ZONE_PAD,
    }
  }
  const all = span(members)
  for (const { id } of template.zones) {
    const set = doc.zones[id]
    if (set?.hidden) continue
    if (set?.x !== undefined) {
      // 자리를 정한 뒤에 AI가 더한 노드는 감싸도록 넓힌다.
      const s = span(zoned.filter((n) => n.zone === id && !n.pinned))
      const [x, y] = [Math.min(set.x, s.x0), Math.min(set.y!, s.y0)]
      out.set(id, { x, y, w: Math.max(set.x + set.w!, s.x1) - x, h: Math.max(set.y! + set.h!, s.y1) - y })
      continue
    }
    const own = members.filter((n) => n.zone === id)
    if (!own.length) continue
    const s = span(own)
    const [x, y] = [columns ? s.x0 : all.x0, columns ? all.y0 : s.y0]
    out.set(id, { x, y, w: (columns ? s.x1 : all.x1) - x, h: (columns ? all.y1 : s.y1) - y })
  }
  return out
}
