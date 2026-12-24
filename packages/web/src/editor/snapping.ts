import type { Box } from '@any-draw/core'
import type { Frame, Gesture, Point } from './gesture.ts'
import { MIN, around, middle, spin } from './shapes.ts'

/** 다른 도형의 변이나 가운데와 거의 맞으면 정확히 맞춘다. Cmd(Ctrl)를 누르면 끈다. */
export interface Magnet {
  /** 맞출 수 있는 선의 자리 */
  lines(axis: 'x' | 'y'): number[]
  /** 이 거리보다 가까우면 맞춘다. 0이면 맞추지 않는다. */
  reach: number
  /** 맞춘 자리를 적어 둔다. 화면에 점선으로 보여 준다. */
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

/** 맞은편 변(Alt를 누르면 가운데)을 고정하고 크기를 바꾼다. 기울어진 도형은 기울어진 방향 그대로 늘린다. */
export function resized(magnet: Magnet, g: Gesture & { kind: 'resize' }, p: Point, { shift, alt }: { shift: boolean; alt: boolean }): Frame {
  const { frame: f, grip } = g
  const c = middle(f)
  const at = f.angle ? p : snap(magnet, { x: p.x - g.hold.x, y: p.y - g.hold.y }, grip)
  const q = f.angle ? spin(at, c, -f.angle) : at
  // 글자는 모서리를 끌면 커지고, 옆을 끌면 줄이 바뀐다.
  const keep = shift || (g.nodes[0]?.shape === 'text' && g.nodes.length === 1 && grip !== 'e' && grip !== 'w')
  const target = f.angle ? { x: q.x - g.hold.x, y: q.y - g.hold.y } : q
  const [sx, sy] = [grip.includes('e') ? 1 : grip.includes('w') ? -1 : 0, grip.includes('s') ? 1 : grip.includes('n') ? -1 : 0]
  const both = alt ? 2 : 1
  const fixed = { x: alt ? c.x : c.x - (sx * f.w) / 2, y: alt ? c.y : c.y - (sy * f.h) / 2 }
  let w = sx ? Math.max(MIN, (target.x - fixed.x) * sx * both) : f.w
  let h = sy ? Math.max(MIN, (target.y - fixed.y) * sy * both) : f.h
  // 기울어진 도형이 섞여 있으면 비율을 지켜야 모양이 찌그러지지 않는다.
  if (keep || (g.nodes.length > 1 && g.nodes.some((n) => (n.angle ?? 0) % 90))) {
    const k = sx && sy ? Math.max(w / f.w, h / f.h) : sx ? w / f.w : h / f.h
    ;[w, h] = [f.w * k, f.h * k]
  }
  ;[w, h] = [Math.round(w), Math.round(h)]
  const local = { x: alt ? c.x : fixed.x + (sx * w) / 2, y: alt ? c.y : fixed.y + (sy * h) / 2 }
  const world = spin(local, c, f.angle)
  return { x: world.x - w / 2, y: world.y - h / 2, w, h, angle: f.angle }
}
