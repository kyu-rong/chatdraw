import type { Doc } from '@chatdraw/core'
import { fail, ok, type Result } from '../../../common/result.ts'

const DAY = 24 * 60 * 60 * 1000
/** Days that a diagram stays after its last change */
export const KEPT_DAYS = 30
export const MAX_BOXES = 300
export const MAX_BYTES = 500_000

export type ChangeFailure = 'expired' | 'too_large'

interface Fields {
  id: string
  doc: Doc
  /** Goes up by one with every change. Saving fails if someone else saved the same one first. */
  revision: number
  expiresAt: Date
}

/** A stored diagram: how long it stays and how large it gets. What a drawing may contain is up to core. */
export class Diagram {
  readonly id: string
  readonly doc: Doc
  readonly revision: number
  readonly expiresAt: Date

  private constructor(fields: Fields) {
    this.id = fields.id
    this.doc = fields.doc
    this.revision = fields.revision
    this.expiresAt = fields.expiresAt
  }

  static create(id: string, doc: Doc, now: Date) {
    return new Diagram({ id, doc, revision: 0, expiresAt: keptFrom(now) })
  }
  /** From the database, without checking the rules again */
  static reconstruct(fields: Fields) {
    return new Diagram(fields)
  }

  /** When it was last changed. It is not stored, because the diagram stays for a fixed time after that. */
  get changedAt() {
    return new Date(this.expiresAt.getTime() - KEPT_DAYS * DAY)
  }

  isExpired(now: Date) {
    return this.expiresAt <= now
  }

  canChange(doc: Doc, now: Date): Result<void, ChangeFailure> {
    if (this.isExpired(now)) return fail('expired')
    if (Object.keys(doc.nodes).length > MAX_BOXES || Buffer.byteLength(JSON.stringify(doc)) > MAX_BYTES) return fail('too_large')
    return ok(undefined)
  }
  change(doc: Doc, now: Date): Result<Diagram, ChangeFailure> {
    const allowed = this.canChange(doc, now)
    return allowed.ok ? ok(new Diagram({ id: this.id, doc, revision: this.revision + 1, expiresAt: keptFrom(now) })) : allowed
  }
}

const keptFrom = (now: Date) => new Date(now.getTime() + KEPT_DAYS * DAY)
