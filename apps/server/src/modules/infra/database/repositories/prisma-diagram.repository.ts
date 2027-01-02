import { docSchema, type Doc } from '@chatdraw/core'
import { Diagram } from '../../../domain/diagram/model/diagram.ts'
import { DiagramRepository } from '../../../domain/diagram/repository/diagram.repository.ts'
import type { OwnIcon } from '../../../domain/diagram/model/icon.ts'
import type { Said } from '../../../domain/diagram/model/said.ts'
import type { Access } from '../../../domain/diagram/model/share-key.ts'
import type { Version } from '../../../domain/diagram/model/version.ts'
import type { Database } from '../database.ts'

type Json = Parameters<Database['orm']['public']['Diagram']['create']>[0]['doc']
/**
 * Drawings and requests are plain JSON, which their types do not say. Postgres refuses two things that JSON allows, and that come
 * with text that was cut or copied badly: the character zero and half an emoji. They are left out, instead of losing the drawing.
 */
const json = (doc: Doc | Said[]) => JSON.parse(JSON.stringify(doc).replace(/\\(?:\\|u0000|ud[89a-f][0-9a-f]{2})/g, (found) => (found === '\\\\' ? found : ''))) as Json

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

  async addViewLink(diagramId: string, hash: string) {
    await this.db.orm.public.ShareLink.upsert({ create: { hash, diagramId, access: 'view' }, update: { diagramId }, conflictOn: ['hash'] })
  }

  async said(id: string) {
    return ((await this.db.orm.public.Conversation.where({ diagramId: id }).first())?.said ?? []) as unknown as Said[]
  }
  async keepSaid(id: string, said: Said[]) {
    await this.db.orm.public.Conversation.upsert({ create: { diagramId: id, said: json(said) }, update: { said: json(said) }, conflictOn: ['diagramId'] })
  }

  async versions(id: string) {
    const all = await this.db.orm.public.Version.where({ diagramId: id })
      .select('at', 'why', 'name', 'revision', 'size')
      .orderBy((v) => v.at.desc())
      .all()
    return all.map(({ at, name, ...version }) => ({ ...version, at: at.getTime(), ...(name !== null && { name }) }))
  }
  async version(id: string, at: number) {
    const found = await this.db.orm.public.Version.where({ diagramId: id, at: new Date(at) })
      .select('doc')
      .first()
    return found ? docSchema.parse(found.doc) : undefined
  }
  async addVersion(id: string, { at, why, name, revision, size }: Version, doc: Doc) {
    await this.db.orm.public.Version.create({ diagramId: id, at: new Date(at), why, name: name?.replaceAll('\0', '').toWellFormed() ?? null, revision, size, doc: json(doc) })
  }
  async deleteVersions(id: string, ats: number[]) {
    await this.db.orm.public.Version.where({ diagramId: id })
      .where((v) => v.at.in(ats.map((at) => new Date(at))))
      .deleteAll()
  }

  async icons(id: string) {
    return this.db.orm.public.Icon.where({ diagramId: id })
      .select('id', 'size')
      .orderBy((i) => i.createdAt.desc())
      .all()
      .toArray()
  }
  async svgs(id: string, icons: string[]) {
    if (!icons.length) return {}
    const found = await this.db.orm.public.Icon.where({ diagramId: id })
      .where((i) => i.id.in(icons))
      .select('id', 'svg')
      .all()
    return Object.fromEntries(found.map((i) => [i.id, i.svg]))
  }
  async addIcon(diagramId: string, { id, size }: OwnIcon, svg: string) {
    await this.db.orm.public.Icon.upsert({ create: { diagramId, id, size, svg }, update: { svg }, conflictOn: ['diagramId', 'id'] })
  }

  async deleteExpired(now: Date) {
    return (await this.db.orm.public.Diagram.where((d) => d.expiresAt.lte(now)).deleteAll()).length
  }
}
