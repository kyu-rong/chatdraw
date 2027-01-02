import { Diagram } from '../src/modules/domain/diagram/diagram.ts'
import { DiagramRepository } from '../src/modules/domain/diagram/diagram.repository.ts'
import type { Said } from '../src/modules/domain/diagram/said.ts'
import type { Access } from '../src/modules/domain/diagram/share-key.ts'

/** Keeps diagrams in memory. repository.test.ts runs the same checks on this and on the real one. */
export class FakeRepository extends DiagramRepository {
  private diagrams = new Map<string, Diagram>()
  private links = new Map<string, { id: string; access: Access }>()

  private talks = new Map<string, Said[]>()

  async create(diagram: Diagram, hashes: Record<Access, string>) {
    this.diagrams.set(diagram.id, diagram)
    for (const access of ['view', 'edit'] as const) this.links.set(hashes[access], { id: diagram.id, access })
  }
  async findByHash(hash: string) {
    const link = this.links.get(hash)
    const diagram = link && this.diagrams.get(link.id)
    return diagram && { diagram, access: link.access }
  }
  async save(diagram: Diagram) {
    if (this.diagrams.get(diagram.id)?.revision !== diagram.revision - 1) return false
    this.diagrams.set(diagram.id, diagram)
    return true
  }
  async replaceHash(from: string, to: string) {
    const link = this.links.get(from)
    if (!link) return false
    this.links.delete(from)
    this.links.set(to, link)
    return true
  }
  async said(id: string) {
    return this.talks.get(id) ?? []
  }
  async keepSaid(id: string, said: Said[]) {
    if (this.diagrams.has(id)) this.talks.set(id, said)
  }
  async deleteExpired(now: Date) {
    const old = [...this.diagrams.values()].filter((d) => d.isExpired(now))
    for (const { id } of old) this.diagrams.delete(id)
    return old.length
  }
}
