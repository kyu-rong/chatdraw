import { NODE_H, NODE_W, type Node } from '../model/model.ts'
import { tableOf } from './table.ts'
import { textOf, textWidth, wrap } from './text.ts'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}
export type Pt = [number, number]
export type PortSide = 'l' | 'r' | 't' | 'b'

/** 크기를 정하지 않은 도형의 크기. 마름모는 글자를 놓을 자리가 좁아 더 크다. */
export const baseOf = ({ shape }: Pick<Node, 'shape'>) => (shape === 'diamond' ? { w: 200, h: 104 } : { w: NODE_W, h: shape === 'pill' ? 56 : NODE_H })
/** 돌리기 전의 크기. AI가 만든 박스는 크기를 정하지 않으므로 기본값을 쓴다. */
export const sizeOf = (n: Node) => {
  if (n.shape === 'text') return textSize(n)
  if (n.columns) {
    const { w, h } = tableOf(n)
    return { w, h }
  }
  const base = baseOf(n)
  return { w: n.w ?? base.w, h: n.h ?? base.h }
}
const texts = new WeakMap<Node, { w: number; h: number }>()
const textSize = (n: Node) => {
  let size = texts.get(n)
  if (!size) texts.set(n, (size = textOf(n)))
  return { w: size.w, h: size.h }
}

/** 점을 가운데 기준으로 돌린다. 각도는 시계 방향의 도(degree)이다. */
export const turn = ([x, y]: Pt, [cx, cy]: Pt, degrees: number): Pt => {
  if (!degrees) return [x, y]
  const [sin, cos] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)]
  return [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos]
}

export const TITLE_SIZE = 16
/** 벤 다이어그램의 원에서 이름이 차지하는 자리 */
export function titleOf(n: Node): Box & { lines: string[] } {
  const size = sizeOf(n)
  const lines = wrap(n.label, TITLE_SIZE, Math.min(180, size.w * 0.6), 2)
  const w = Math.max(...lines.map((line) => textWidth(line, TITLE_SIZE)))
  const h = lines.length * TITLE_SIZE * 1.3
  return { lines, x: n.x + (size.w - w) / 2, y: n.y + size.h * (n.set === 'bottom' ? 0.88 : 0.12) - h / 2, w, h }
}

const boxes = new WeakMap<Node, Box>()
/** 노드가 화면에서 차지하는 네모. 돌린 도형은 모서리까지 감싼다. */
export function boxOf(n: Node): Box {
  let box = boxes.get(n)
  if (!box) {
    const { w, h } = sizeOf(n)
    const a = ((n.angle ?? 0) * Math.PI) / 180
    const [sin, cos] = [Math.abs(Math.sin(a)), Math.abs(Math.cos(a))]
    const [bw, bh] = !n.angle
      ? [w, h]
      : n.shape === 'ellipse'
        ? [Math.hypot(w * cos, h * sin), Math.hypot(w * sin, h * cos)]
        : n.shape === 'diamond'
          ? [Math.max(w * cos, h * sin), Math.max(w * sin, h * cos)]
          : [w * cos + h * sin, w * sin + h * cos]
    boxes.set(n, (box = { x: n.x + (w - bw) / 2, y: n.y + (h - bh) / 2, w: bw, h: bh }))
  }
  return box
}

/** 가운데가 원점인 좌표에서 도형의 어디쯤인지 잰다. 1보다 작으면 안쪽, 1이면 테두리다. */
const depth = (n: Node, w: number, h: number, x: number, y: number) => {
  if (n.shape === 'pill') {
    const r = Math.min(w, h) / 2
    return Math.hypot(Math.max(0, Math.abs(x) - w / 2 + r), Math.max(0, Math.abs(y) - h / 2 + r)) / r
  }
  const [u, v] = [Math.abs(x) / (w / 2), Math.abs(y) / (h / 2)]
  return n.shape === 'ellipse' ? Math.hypot(u, v) : n.shape === 'diamond' ? u + v : Math.max(u, v)
}

/** pad만큼 넓힌(음수면 좁힌) 도형 안에 점이 있는지 확인한다. */
export function insideNode(n: Node, p: Pt, pad = 0): boolean {
  const { w, h } = sizeOf(n)
  const c: Pt = [n.x + w / 2, n.y + h / 2]
  const [x, y] = turn(p, c, -(n.angle ?? 0))
  const [gw, gh] = [w + pad * 2, h + pad * 2]
  return gw > 0 && gh > 0 && depth(n, gw, gh, x - c[0], y - c[1]) <= 1
}

/** 둥근 모서리의 크기. 도형이 크면 모서리도 그만큼 둥글어야 같은 인상을 준다. */
export const cornerOf = ({ w, h }: { w: number; h: number }, least = 8) => Math.min(w / 2, h / 2, Math.max(least, Math.min(w, h) * 0.1))

/** 선이 붙는 자리. 도형의 한쪽에서 offset만큼 비켜난 곳의 실제 테두리 위 점이다. */
export function portOf(n: Node, side: PortSide, offset: number): Pt {
  const box = boxOf(n)
  const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2]
  const flat = side === 'l' || side === 'r'
  const sign = side === 'l' || side === 't' ? -1 : 1
  const reach = (flat ? box.w : box.h) / 2
  const at = (d: number): Pt => (flat ? [cx + sign * d, cy + offset] : [cx + offset, cy + sign * d])
  if (!n.angle && (!n.shape || n.shape === 'rect' || n.shape === 'text')) return at(reach)
  if (n.shape === 'diamond' && n.corners !== 'sharp' && (n.angle ?? 0) % 90 === 0) {
    // 둥글린 꼭짓점은 뾰족한 꼭짓점보다 안쪽에 있다. 그리는 곡선과 같은 식으로 그만큼 들인다.
    const k = cornerOf(box) / Math.hypot(box.w / 2, box.h / 2)
    const [deep, wide] = [reach * k, ((flat ? box.h : box.w) / 2) * k]
    if (Math.abs(offset) < wide) return at(Math.round((reach - (deep * (1 + (offset / wide) ** 2)) / 2) * 100) / 100)
  }
  // 바깥에서 안쪽으로 들어가며 처음 닿는 테두리를 찾는다. 도형과 각도에 상관없이 같은 방법을 쓴다.
  let [out, into] = [reach, 0]
  if (!insideNode(n, at(0))) return at(reach)
  for (let i = 0; i < 20; i++) {
    const mid = (out + into) / 2
    if (insideNode(n, at(mid))) into = mid
    else out = mid
  }
  return at(Math.round(out * 100) / 100)
}
