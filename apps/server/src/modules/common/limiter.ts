/** Counts something for each key, and starts again from zero when a span of time has passed. */
export class Limiter {
  private readonly max: number
  private readonly span: number
  private readonly now: () => number
  private readonly counts = new Map<string, { used: number; until: number }>()
  constructor(max: number, span: number, now = Date.now) {
    this.max = max
    this.span = span
    this.now = now
  }

  /** Milliseconds until the key may go on, or 0 if it may now */
  wait(key: string) {
    const count = this.counts.get(key)
    return count && count.used >= this.max ? Math.max(0, count.until - this.now()) : 0
  }

  add(key: string, amount = 1) {
    const count = this.counts.get(key)
    if (count && count.until > this.now()) return void (count.used += amount)
    this.counts.delete(key)
    this.counts.set(key, { used: amount, until: this.now() + this.span })
    // The oldest come first, so this stops at the first one that still counts. Many different keys must not fill the memory either.
    for (const [old, { until }] of this.counts) {
      if (until > this.now() && this.counts.size <= MAX_KEYS) break
      this.counts.delete(old)
    }
  }
}

const MAX_KEYS = 100_000
