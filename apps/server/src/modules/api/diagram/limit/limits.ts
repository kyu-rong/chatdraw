import type { EventEmitter } from 'node:events'
import { BlockList, isIPv4 } from 'node:net'
import { Limiter } from '../../../common/limiter.ts'
import { fail, type Result } from '../../../common/result.ts'
import type { Spent } from '../../../domain/diagram/gateway/drawer.ts'
import { keyIn } from '../../../domain/diagram/model/share-key.ts'

const [SECOND, MINUTE, HOUR] = [1000, 60_000, 3_600_000]

/**
 * Everyone who uses Claude on the web or the phone reaches us from these addresses, and nothing tells them apart.
 * They are fixed: https://platform.claude.com/docs/en/api/ip-addresses
 * ChatGPT is not here, because it spreads its users over hundreds of addresses that change.
 */
const claude = new BlockList()
claude.addSubnet('160.79.104.0', 21)
claude.addSubnet('153.61.208.0', 20)
const peopleAt = (who: string) => (isIPv4(who) && claude.check(who) ? 16 : 1)

class PerAddress extends Limiter {
  override add(who: string, amount = 1) {
    return super.add(who, amount / peopleAt(who))
  }
}

/**
 * What one address or one diagram may use, so that nobody slows the server down for the others.
 * They are generous, because everyone in an office or behind an AI app on the web can share one address.
 * ponytail: counted in the memory of each server. Several servers would need one place to count, such as Redis.
 */
export class Limits {
  /** Requests from one address */
  readonly requests = new PerAddress(300, MINUTE)
  /** Links from one address that lead nowhere */
  readonly unknown = new PerAddress(60, MINUTE)
  /** New diagrams from one address */
  readonly created = new PerAddress(60, HOUR)
  /** Changes made by hand, from one address */
  readonly edits = new PerAddress(600, MINUTE)
  /** Uploaded icons, from one address */
  readonly uploads = new PerAddress(120, HOUR)
  /** Milliseconds spent drawing, because one drawing can take a thousand times as long as another */
  private readonly drawingFrom = new PerAddress(20 * SECOND, MINUTE)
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

  /** Opens a link. An address that tried too many wrong ones no longer learns which are wrong, but a right one still opens. */
  async open<T, F extends string>(who: string, link: string, run: (key: string) => Promise<Result<T, F>>): Promise<Result<T, F | 'not_found' | 'slow_down'>> {
    const key = keyIn(link)
    const result = key ? await run(key) : fail('not_found')
    if (result.ok || result.reason !== 'not_found') return result
    if (this.unknown.wait(who)) return fail('slow_down')
    this.unknown.add(who)
    return result
  }

  async draw<T, F extends string>(who: string, diagram: string, run: (spent: Spent) => Promise<Result<T, F>>): Promise<Result<T, F | 'slow_down'>> {
    const running = this.running.get(who) ?? 0
    if (running >= 5 * peopleAt(who) || this.drawingFrom.wait(who) || this.drawingOn.wait(diagram)) return fail('slow_down')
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
