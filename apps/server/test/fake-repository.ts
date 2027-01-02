import type { Doc } from '@chatdraw/core'
import { Diagram } from '../src/modules/domain/diagram/model/diagram.ts'
import { DiagramRepository } from '../src/modules/domain/diagram/repository/diagram.repository.ts'
import type { OwnIcon } from '../src/modules/domain/diagram/model/icon.ts'
import type { Said } from '../src/modules/domain/diagram/model/said.ts'
import type { Access } from '../src/modules/domain/diagram/model/share-key.ts'
import type { Version } from '../src/modules/domain/diagram/model/version.ts'

/** Keeps diagrams in memory. repository.test.ts runs the same checks on this and on the real one. */
export class FakeRepository extends DiagramRepository {
  private diagrams = new Map<string, Diagram>()
  private links = new Map<string, { id: string; access: Access }>()

  private talks = new Map<string, Said[]>()
  private past = new Map<string, { version: Version; doc: Doc }[]>()
  private uploads = new Map<string, { icon: OwnIcon; svg: string }[]>()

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
  async addViewLink(id: string, hash: string) {
    this.links.set(hash, { id, access: 'view' })
  }
  async said(id: string) {
    return this.talks.get(id) ?? []
  }
  async keepSaid(id: string, said: Said[]) {
    if (this.diagrams.has(id)) this.talks.set(id, said)
  }
  async versions(id: string) {
    return (this.past.get(id) ?? []).map((v) => v.version).toSorted((a, b) => b.at - a.at)
  }
  async version(id: string, at: number) {
    return this.past.get(id)?.find((v) => v.version.at === at)?.doc
  }
  async addVersion(id: string, version: Version, doc: Doc) {
    this.past.set(id, [...(this.past.get(id) ?? []), { version, doc }])
  }
  async deleteVersions(id: string, ats: number[]) {
    this.past.set(
      id,
      (this.past.get(id) ?? []).filter((v) => !ats.includes(v.version.at)),
    )
  }
  async icons(id: string) {
    return (this.uploads.get(id) ?? []).map((u) => u.icon)
  }
  async svgs(id: string, icons: string[]) {
    return Object.fromEntries((this.uploads.get(id) ?? []).flatMap(({ icon, svg }) => (icons.includes(icon.id) ? [[icon.id, svg]] : [])))
  }
  async addIcon(id: string, icon: OwnIcon, svg: string) {
    this.uploads.set(id, [{ icon, svg }, ...(this.uploads.get(id) ?? []).filter((u) => u.icon.id !== icon.id)])
  }
  async deleteExpired(now: Date) {
    const old = [...this.diagrams.values()].filter((d) => d.isExpired(now))
    for (const { id } of old) this.diagrams.delete(id)
    return old.length
  }
}
