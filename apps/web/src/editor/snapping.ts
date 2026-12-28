import type { Box } from '@chatdraw/core'
import type { Frame, Gesture, Point } from './gesture.ts'
import { MIN, around, middle, spin } from './shapes.ts'

/** Aligns exactly when nearly in line with a side or the middle of another shape. Holding Cmd (Ctrl) turns it off. */
export interface Magnet {
  /** Positions of lines to align with */
  lines(axis: 'x' | 'y'): number[]
  /** Aligns when closer than this distance. 0 turns it off. */
  reach: number
  /** Records where it aligned, to show as a dotted line. */
  guides: { x?: number; y?: number }
}

export function align(magnet: Magnet, boxes: Box[], by: Point, lock?: 'x' | 'y'): Point {
  const b = around(boxes)
  const out = { ...by }
  for (const axis of ['x', 'y'] as const) {
    const size = axis === 'x' ? b.w : b.h
    let best = magnet.reach
    if (axis === lock || !best) continue
    const others = magnet.lines(axis)
    for (const own of [size / 2, 0, size]) {
      const want = b[axis] + by[axis] + own
      for (const line of others) {
        if (Math.abs(line - want) >= best) continue
        best = Math.abs(line - want)
        out[axis] = line - own - b[axis]
        magnet.guides[axis] = line
      }
    }
  }
  return out
}

export function snap(magnet: Magnet, p: Point, grip: string = 'ns ew'): Point {
  const out = { ...p }
  for (const axis of ['x', 'y'] as const) {
    if (!(axis === 'x' ? /[ew]/ : /[ns]/).test(grip)) continue
    let best = magnet.reach
    if (best) for (const line of magnet.lines(axis)) if (Math.abs(line - p[axis]) < best) [best, out[axis], magnet.guides[axis]] = [Math.abs(line - p[axis]), line, line]
  }
  return out
}

/** Resizes with the opposite side fixed (or the middle with Alt). A rotated shape grows along its own direction. */
export function resized(magnet: Magnet, g: Gesture & { kind: 'resize' }, p: Point, { shift, alt }: { shift: boolean; alt: boolean }): Frame {
  const { frame: f, grip } = g
  const c = middle(f)
  const at = f.angle ? p : snap(magnet, { x: p.x - g.hold.x, y: p.y - g.hold.y }, grip)
  const q = f.angle ? spin(at, c, -f.angle) : at
  // Dragging a corner of text scales it, and dragging a side rewraps the lines.
  const keep = shift || (g.nodes[0]?.shape === 'text' && g.nodes.length === 1 && grip !== 'e' && grip !== 'w')
  const target = f.angle ? { x: q.x - g.hold.x, y: q.y - g.hold.y } : q
  const [sx, sy] = [grip.includes('e') ? 1 : grip.includes('w') ? -1 : 0, grip.includes('s') ? 1 : grip.includes('n') ? -1 : 0]
  const both = alt ? 2 : 1
  const fixed = { x: alt ? c.x : c.x - (sx * f.w) / 2, y: alt ? c.y : c.y - (sy * f.h) / 2 }
  let w = sx ? Math.max(MIN, (target.x - fixed.x) * sx * both) : f.w
  let h = sy ? Math.max(MIN, (target.y - fixed.y) * sy * both) : f.h
  // If the selection includes a rotated shape, the ratio must be kept or the shape would be distorted.
  if (keep || (g.nodes.length > 1 && g.nodes.some((n) => (n.angle ?? 0) % 90))) {
    const k = sx && sy ? Math.max(w / f.w, h / f.h) : sx ? w / f.w : h / f.h
    ;[w, h] = [f.w * k, f.h * k]
  }
  ;[w, h] = [Math.round(w), Math.round(h)]
  const local = { x: alt ? c.x : fixed.x + (sx * w) / 2, y: alt ? c.y : fixed.y + (sy * h) / 2 }
  const world = spin(local, c, f.angle)
  return { x: world.x - w / 2, y: world.y - h / 2, w, h, angle: f.angle }
}
