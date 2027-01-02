import { createHmac, randomBytes } from 'node:crypto'
import type { Use, UsageRepository } from '../repository/usage.repository.ts'

/** More than this in a minute is an attack, and would only fill the database. */
const MOST_WAITING = 5000
/** The day in Korea, where the people who read the numbers are */
const today = () => new Date().toLocaleDateString('sv', { timeZone: 'Asia/Seoul' })

/**
 * Counts how chatdraw is used, never what is drawn or asked. Nobody waits for it: the numbers are saved once in a while.
 * ponytail: what is not saved yet is lost when the server crashes.
 */
export class Usage {
  private waiting = new Map<string, Use>()
  /** Never stored, so nobody can find out later which address a visitor had. A new version counts today's visitors again. */
  private readonly salt = randomBytes(32)
  private readonly uses: UsageRepository
  constructor(uses: UsageRepository) {
    this.uses = uses
  }

  add(what: Use['what'], by: string, times = 1, day = today()) {
    const key = `${day} ${what} ${by}`
    const use = this.waiting.get(key)
    if (use) use.times += times
    else if (this.waiting.size < MOST_WAITING) this.waiting.set(key, { day, what, by, times })
  }

  /** The same visitor is someone else tomorrow. */
  visit(address: string, browser = '') {
    this.add('visit', createHmac('sha256', this.salt).update(`${today()} ${address} ${browser}`).digest('base64url').slice(0, 16))
  }

  /** An AI app says its own name, so it can be anything. */
  connect(app: unknown) {
    const name = typeof app === 'string' ? app.toLowerCase().replace(/[^a-z0-9._ -]/g, '') : ''
    this.add('connect', name.trim().slice(0, 40) || 'unknown')
  }

  async save() {
    const uses = [...this.waiting.values()]
    if (!uses.length) return
    this.waiting = new Map()
    try {
      await this.uses.add(uses)
    } catch (error) {
      for (const { what, by, times, day } of uses) this.add(what, by, times, day)
      throw error
    }
  }
}
