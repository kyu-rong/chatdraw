import type { EventEmitter } from 'node:events'
import { Limiter } from '../../common/limiter.ts'
import { fail, type Result } from '../../common/result.ts'
import type { Spent } from '../../domain/diagram/drawer.ts'
import { keyIn } from '../../domain/diagram/share-key.ts'

const [SECOND, MINUTE, HOUR] = [1000, 60_000, 3_600_000]

/**
 * What one address or one diagram may use, so that nobody slows the server down for the others.
 * They are generous, because everyone in an office or behind an AI app on the web can share one address.
 * ponytail: counted in the memory of each server. Several servers would need one place to count, such as Redis.
 */
export class Limits {
  /** Requests from one address */
  readonly requests = new Limiter(300, MINUTE)
  /** Links from one address that lead nowhere */
  readonly unknown = new Limiter(60, MINUTE)
  /** New diagrams from one address */
  readonly created = new Limiter(60, HOUR)
  /** Changes made by hand, from one address */
  readonly edits = new Limiter(600, MINUTE)
  /** Uploaded icons, from one address */
  readonly uploads = new Limiter(120, HOUR)
  /** Milliseconds spent drawing, because one drawing can take a thousand times as long as another */
  private readonly drawingFrom = new Limiter(20 * SECOND, MINUTE)
  private readonly drawingOn = new Limiter(10 * SECOND, MINUTE)
  /** Drawings of one address that are not finished. Their time is only known afterwards. */
  private readonly running = new Map<string, number>()

  /** Pages that stay connected, from one address */
  private readonly watching = new Map<string, number>()

  /** Whether one more page may stay connected. Ends with the connection. */
  watch(who: string, connection: EventEmitter) {
    const watching = this.watching.get(who) ?? 0
    if (watching >= 200) return false
    this.watching.set(who, watching + 1)
    connection.on('close', () => {
      const left = this.watching.get(who)! - 1
      if (left) this.watching.set(who, left)
      else this.watching.delete(who)
    })
    return true
  }

  /** Opens a link, unless too many from this address led nowhere. */
  async open<T, F extends string>(who: string, link: string, run: (key: string) => Promise<Result<T, F>>): Promise<Result<T, F | 'not_found' | 'slow_down'>> {
    if (this.unknown.wait(who)) return fail('slow_down')
    const key = keyIn(link)
    const result = key ? await run(key) : fail('not_found')
    if (!result.ok && result.reason === 'not_found') this.unknown.add(who)
    return result
  }

  async draw<T, F extends string>(who: string, diagram: string, run: (spent: Spent) => Promise<Result<T, F>>): Promise<Result<T, F | 'slow_down'>> {
    const running = this.running.get(who) ?? 0
    if (running >= 5 || this.drawingFrom.wait(who) || this.drawingOn.wait(diagram)) return fail('slow_down')
    this.running.set(who, running + 1)
    try {
      return await run((took) => {
        this.drawingFrom.add(who, took)
        this.drawingOn.add(diagram, took)
      })
    } finally {
      const left = this.running.get(who)! - 1
      if (left) this.running.set(who, left)
      else this.running.delete(who)
    }
  }
}
