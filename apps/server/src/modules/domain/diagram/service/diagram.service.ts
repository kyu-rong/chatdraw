import { randomUUID } from 'node:crypto'
import type { Doc } from '@chatdraw/core'
import { fail, ok, type Result } from '../../../common/result.ts'
import { Diagram, type ChangeFailure } from '../model/diagram.ts'
import type { DiagramRepository } from '../repository/diagram.repository.ts'
import { hashOf, newKey, viewKeyOf, type Access } from '../model/share-key.ts'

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
    const edit = newKey()
    const keys = { view: viewKeyOf(edit), edit }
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
   * If draw returns the same doc, nothing is saved and there is no change.
   */
  async edit<T, F extends string>(
    key: string,
    now: Date,
    draw: (diagram: Diagram) => Promise<Result<{ doc: Doc; answer: T }, F>>,
  ): Promise<Result<{ answer: T; change?: { before: Diagram; after: Diagram } }, EditFailure | F>> {
    for (let i = 0; i < TRIES; i++) {
      const opened = await this.open(key, 'edit', now)
      if (!opened.ok) return opened
      const drawn = await draw(opened.value)
      if (!drawn.ok) return drawn
      const { doc, answer } = drawn.value
      if (doc === opened.value.doc) return ok({ answer })
      const changed = opened.value.change(doc, now)
      if (!changed.ok) return changed
      if (await this.diagrams.save(changed.value)) return ok({ answer, change: { before: opened.value, after: changed.value } })
    }
    return fail('busy')
  }

  /** Replaces the edit link, so that nobody can use the old one anymore. The view link stays. */
  async renewEditKey(key: string, now: Date): Promise<Result<{ key: string; diagram: Diagram }, OpenFailure>> {
    const opened = await this.open(key, 'edit', now)
    if (!opened.ok) return opened
    const next = newKey()
    return (await this.diagrams.replaceHash(hashOf(key), hashOf(next))) ? ok({ key: next, diagram: opened.value }) : fail('not_found')
  }

  /** The key of a view link, for someone who may edit. It is the same one every time. */
  async viewKey(key: string, now: Date): Promise<Result<string, OpenFailure>> {
    const opened = await this.open(key, 'edit', now)
    if (!opened.ok) return opened
    const view = viewKeyOf(key)
    await this.diagrams.addViewLink(opened.value.id, hashOf(view))
    return ok(view)
  }

  deleteExpired(now: Date) {
    return this.diagrams.deleteExpired(now)
  }
}
