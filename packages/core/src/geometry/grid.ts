const CELL = 256

/** Divides the plane into cells, to find what is nearby without scanning everything. */
export class Grid<T> {
  private cells = new Map<number, { x0: number; y0: number; x1: number; y1: number; item: T; seen: number }[]>()
  private turn = 0

  add(x0: number, y0: number, x1: number, y1: number, item: T) {
    const entry = { x0, y0, x1, y1, item, seen: 0 }
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) {
        const key = cx * 1e6 + cy
        const cell = this.cells.get(key)
        if (cell) cell.push(entry)
        else this.cells.set(key, [entry])
      }
    }
  }

  /** Visits everything that touches the given area once. Stops when visit returns true. */
  near(x0: number, y0: number, x1: number, y1: number, visit: (item: T) => boolean | void) {
    const turn = ++this.turn
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) {
        for (const entry of this.cells.get(cx * 1e6 + cy) ?? []) {
          // Something that spans several cells is counted only once.
          if (entry.seen === turn) continue
          entry.seen = turn
          if (entry.x0 <= x1 && entry.x1 >= x0 && entry.y0 <= y1 && entry.y1 >= y0 && visit(entry.item)) return
        }
      }
    }
  }
}
