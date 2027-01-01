import { docSchema, type Doc } from '@chatdraw/core'
import { Diagram } from '../../domain/diagram/diagram.ts'
import { DiagramRepository } from '../../domain/diagram/diagram.repository.ts'
import type { Access } from '../../domain/diagram/share-key.ts'
import type { Database } from '../database/database.ts'

type Json = Parameters<Database['orm']['public']['Diagram']['create']>[0]['doc']
/** A drawing is plain JSON, which its type does not say. */
const json = (doc: Doc) => doc as unknown as Json

export class PrismaDiagramRepository extends DiagramRepository {
  private readonly db: Database
  constructor(db: Database) {
    super()
    this.db = db
  }

  async create({ id, doc, revision, expiresAt }: Diagram, hashes: Record<Access, string>) {
    await this.db.transaction(async (tx) => {
      await tx.orm.public.Diagram.create({ id, doc: json(doc), revision, expiresAt })
      for (const access of ['view', 'edit'] as const) await tx.orm.public.ShareLink.create({ hash: hashes[access], diagramId: id, access })
    })
  }

  async findByHash(hash: string) {
    const link = await this.db.orm.public.ShareLink.where({ hash }).include('diagram').first()
    if (!link) return
    const { id, doc, revision, expiresAt } = link.diagram
    return { diagram: Diagram.reconstruct({ id, doc: docSchema.parse(doc), revision, expiresAt }), access: link.access }
  }

  async save({ id, doc, revision, expiresAt }: Diagram) {
    // Matches nothing if someone else saved first, because the revision has moved on.
    const saved = await this.db.orm.public.Diagram.where({ id, revision: revision - 1 }).updateFirst({ doc: json(doc), revision, expiresAt })
    return saved !== null
  }

  async replaceHash(from: string, to: string) {
    return (await this.db.orm.public.ShareLink.where({ hash: from }).updateFirst({ hash: to })) !== null
  }

  async deleteExpired(now: Date) {
    return (await this.db.orm.public.Diagram.where((d) => d.expiresAt.lte(now)).deleteAll()).length
  }
}
