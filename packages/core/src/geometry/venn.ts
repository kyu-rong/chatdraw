import type { Node } from '../model/model.ts'
import { insideNode, sizeOf, turn, type Pt } from './geometry.ts'

/** Whether a point is inside the chosen circles and touches none of the others */
export const only = (circles: Node[], ids: string[], p: Pt, pad: number) => circles.every((c) => insideNode(c, p, ids.includes(c.id) ? -pad : pad) === ids.includes(c.id))

/** The outline of the area inside the given circles and outside the others. It finds the arcs of each circle that touch the area and joins them end to end. */
export function areaOf(circles: Node[], ids: string[]): Pt[][] {
  const STEPS = 180
  const arcs: Pt[][] = []
  for (const c of circles) {
    const { w, h } = sizeOf(c)
    const center: Pt = [c.x + w / 2, c.y + h / 2]
    const at = (i: number): Pt => turn([center[0] + (w / 2) * Math.cos((i / STEPS) * Math.PI * 2), center[1] + (h / 2) * Math.sin((i / STEPS) * Math.PI * 2)], center, c.angle ?? 0)
    const on = (i: number) =>
      only(
        circles.filter((o) => o !== c),
        ids,
        at(i),
        0,
      )
    /** Narrows down the boundary between where it touches and where it does not. */
    const edge = (yes: number, no: number) => {
      for (let k = 0; k < 14; k++) on((yes + no) / 2) ? (yes = (yes + no) / 2) : (no = (yes + no) / 2)
      return at(yes)
    }
    const steps = Array.from({ length: STEPS }, (_, i) => i)
    const add = (arc: Pt[]) => arcs.push(ids.includes(c.id) ? arc : arc.reverse())
    if (steps.every(on)) add([...steps.map(at), at(0)])
    else
      for (const i of steps) {
        if (!on(i) || on(i - 1)) continue
        let end = i
        while (on(end + 1)) end++
        add([edge(i, i - 1), ...Array.from({ length: end - i + 1 }, (_, k) => at(i + k)), edge(end, end + 1)])
      }
  }
  const loops: Pt[][] = []
  const far = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1])
  for (let loop = arcs.shift(); loop; loop = arcs.shift()) {
    for (;;) {
      const end = loop.at(-1)!
      const next = arcs.reduce<Pt[] | undefined>((a, b) => (far(b[0]!, end) < far((a ?? loop!)[0]!, end) ? b : a), undefined)
      if (!next) break
      loop.push(...arcs.splice(arcs.indexOf(next), 1)[0]!)
    }
    loops.push(loop)
  }
  return loops
}
