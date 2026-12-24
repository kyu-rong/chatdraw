const CELL = 256

/** 평면을 칸으로 나눠, 전체를 훑지 않고 가까운 것만 찾는다. */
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

  /** 주어진 영역에 닿는 것을 한 번씩 넘긴다. visit이 true를 돌려주면 멈춘다. */
  near(x0: number, y0: number, x1: number, y1: number, visit: (item: T) => boolean | void) {
    const turn = ++this.turn
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) {
        for (const entry of this.cells.get(cx * 1e6 + cy) ?? []) {
          // 여러 칸에 걸친 것은 한 번만 센다.
          if (entry.seen === turn) continue
          entry.seen = turn
          if (entry.x0 <= x1 && entry.x1 >= x0 && entry.y0 <= y1 && entry.y1 >= y0 && visit(entry.item)) return
        }
      }
    }
  }
}
