import { NODE_H, NODE_W, isPicture, type Node } from '../model/model.ts'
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

/** The height of a picture of people, and of the space for the name under it */
const PICTURE = 128
export const CAPTION = 60

/** The size of a shape whose size is not set. A diamond is larger because it has less room for text. */
export const baseOf = (n: Pick<Node, 'shape' | 'icon' | 'columns' | 'set' | 'w' | 'h' | 'scale'>) => {
  const { w, h } = n.shape === 'diamond' ? { w: 200, h: 104 } : { w: NODE_W, h: isPicture(n) ? PICTURE + CAPTION : n.shape === 'pill' ? 56 : NODE_H }
  return n.scale === 'large' ? { w: w * 1.5, h: h * 1.5 } : { w, h }
}
/** The size before rotation. Boxes made by the AI have no size, so the default is used. */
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

/** Rotates a point around the center. The angle is clockwise, in degrees. */
export const turn = ([x, y]: Pt, [cx, cy]: Pt, degrees: number): Pt => {
  if (!degrees) return [x, y]
  const [sin, cos] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)]
  return [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos]
}

export const TITLE_SIZE = 16
/** The space the name takes in a circle of a Venn diagram */
export function titleOf(n: Node): Box & { lines: string[] } {
  const size = sizeOf(n)
  const lines = wrap(n.label, TITLE_SIZE, Math.min(180, size.w * 0.6), 2)
  const w = Math.max(...lines.map((line) => textWidth(line, TITLE_SIZE)))
  const h = lines.length * TITLE_SIZE * 1.3
  return { lines, x: n.x + (size.w - w) / 2, y: n.y + size.h * (n.set === 'bottom' ? 0.88 : 0.12) - h / 2, w, h }
}

const boxes = new WeakMap<Node, Box>()
/** The rectangle a node takes on the canvas. For a rotated shape it covers the corners too. */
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

/** Measures where a point is in the shape, with the center as the origin. Below 1 is inside, 1 is on the border. */
const depth = (n: Node, w: number, h: number, x: number, y: number) => {
  if (n.shape === 'pill') {
    const r = Math.min(w, h) / 2
    return Math.hypot(Math.max(0, Math.abs(x) - w / 2 + r), Math.max(0, Math.abs(y) - h / 2 + r)) / r
  }
  const [u, v] = [Math.abs(x) / (w / 2), Math.abs(y) / (h / 2)]
  return n.shape === 'ellipse' ? Math.hypot(u, v) : n.shape === 'diamond' ? u + v : Math.max(u, v)
}

/** Checks whether a point is inside the shape grown by pad (shrunk if negative). */
export function insideNode(n: Node, p: Pt, pad = 0): boolean {
  const { w, h } = sizeOf(n)
  const c: Pt = [n.x + w / 2, n.y + h / 2]
  const [x, y] = turn(p, c, -(n.angle ?? 0))
  const [gw, gh] = [w + pad * 2, h + pad * 2]
  return gw > 0 && gh > 0 && depth(n, gw, gh, x - c[0], y - c[1]) <= 1
}

/** The radius of rounded corners. Larger shapes need rounder corners to look the same. */
export const cornerOf = ({ w, h }: { w: number; h: number }, least = 8) => Math.min(w / 2, h / 2, Math.max(least, Math.min(w, h) * 0.1))

/** Where an arrow attaches: the point on the actual border, offset from the middle of one side. */
export function portOf(n: Node, side: PortSide, offset: number): Pt {
  const box = boxOf(n)
  const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2]
  const flat = side === 'l' || side === 'r'
  const sign = side === 'l' || side === 't' ? -1 : 1
  const reach = (flat ? box.w : box.h) / 2
  const at = (d: number): Pt => (flat ? [cx + sign * d, cy + offset] : [cx + offset, cy + sign * d])
  if (!n.angle && (!n.shape || n.shape === 'rect' || n.shape === 'text')) return at(reach)
  if (n.shape === 'diamond' && n.corners !== 'sharp' && (n.angle ?? 0) % 90 === 0) {
    // A rounded vertex lies further in than a sharp one. Move in by the same formula as the drawn curve.
    const k = cornerOf(box) / Math.hypot(box.w / 2, box.h / 2)
    const [deep, wide] = [reach * k, ((flat ? box.h : box.w) / 2) * k]
    if (Math.abs(offset) < wide) return at(Math.round((reach - (deep * (1 + (offset / wide) ** 2)) / 2) * 100) / 100)
  }
  // Moves from outside to inside and finds the first border it meets. The method is the same for every shape and angle.
  let [out, into] = [reach, 0]
  if (!insideNode(n, at(0))) return at(reach)
  for (let i = 0; i < 20; i++) {
    const mid = (out + into) / 2
    if (insideNode(n, at(mid))) into = mid
    else out = mid
  }
  return at(Math.round(out * 100) / 100)
}
