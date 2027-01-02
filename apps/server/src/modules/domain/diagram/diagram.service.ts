import { randomUUID } from 'node:crypto'
import type { Doc } from '@chatdraw/core'
import { fail, ok, type Result } from '../../common/result.ts'
import { Diagram, type ChangeFailure } from './diagram.ts'
import type { DiagramRepository } from './diagram.repository.ts'
import { hashOf, newKey, type Access } from './share-key.ts'

export type OpenFailure = 'not_found' | 'view_only'
export type EditFailure = OpenFailure | ChangeFailure | 'busy'

/** Times to try again when someone else saved in between */
const TRIES = 5

export class DiagramService {
  private readonly diagrams: DiagramRepository
  constructor(diagrams: DiagramRepository) {
    this.diagrams = diagrams
  }

  async create(doc: Doc, now: Date) {
    const keys = { view: newKey(), edit: newKey() }
    const diagram = Diagram.create(randomUUID(), doc, now)
    await this.diagrams.create(diagram, { view: hashOf(keys.view), edit: hashOf(keys.edit) })
    return { diagram, keys }
  }

  /** An expired diagram looks the same as one that never existed. */
  async open(key: string, need: Access, now: Date): Promise<Result<Diagram, OpenFailure>> {
    const found = await this.diagrams.findByHash(hashOf(key))
    if (!found || found.diagram.isExpired(now)) return fail('not_found')
    return need === 'edit' && found.access !== 'edit' ? fail('view_only') : ok(found.diagram)
  }

  /**
   * Runs draw on the stored diagram and saves what comes out. If someone else saved in between, it draws again on top of their work, so neither is lost.
   * If draw returns the same doc, nothing is saved.
   */
  async edit<T>(key: string, now: Date, draw: (doc: Doc) => Promise<{ doc: Doc; answer: T }>): Promise<Result<T, EditFailure>> {
    for (let i = 0; i < TRIES; i++) {
      const opened = await this.open(key, 'edit', now)
      if (!opened.ok) return opened
      const { doc, answer } = await draw(opened.value.doc)
      if (doc === opened.value.doc) return ok(answer)
      const changed = opened.value.change(doc, now)
      if (!changed.ok) return changed
      if (await this.diagrams.save(changed.value)) return ok(answer)
    }
    return fail('busy')
  }

  deleteExpired(now: Date) {
    return this.diagrams.deleteExpired(now)
  }
}
