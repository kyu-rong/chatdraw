import { Injectable } from '@nestjs/common'
import { iconsOf } from '@chatdraw/core'
import { DiagramRepository } from '../../../domain/diagram/repository/diagram.repository.ts'
import { DiagramService } from '../../../domain/diagram/service/diagram.service.ts'
import type { Access } from '../../../domain/diagram/model/share-key.ts'
import { Drawer } from '../../../domain/diagram/gateway/drawer.ts'
import { Limits } from '../limit/limits.ts'

/** Pictures to keep. A link that many people open at once is drawn only once. */
const KEPT = 100

@Injectable()
export class ViewDiagramUseCase {
  private readonly diagrams: DiagramService
  private readonly drawer: Drawer
  private readonly limits: Limits
  private readonly pictures = new Map<string, { revision: number; svg: ReturnType<Drawer['picture']> }>()
  private readonly stored: DiagramRepository
  constructor(diagrams: DiagramService, drawer: Drawer, limits: Limits, stored: DiagramRepository) {
    this.diagrams = diagrams
    this.drawer = drawer
    this.limits = limits
    this.stored = stored
  }

  open(who: string, link: string, need: Access = 'view') {
    return this.limits.open(who, link, (key) => this.diagrams.open(key, need, new Date()))
  }

  async picture(who: string, link: string) {
    const opened = await this.open(who, link)
    if (!opened.ok) return opened
    const { id, revision, doc } = opened.value
    const kept = this.pictures.get(id)
    if (kept?.revision === revision) return kept.svg
    const svg = this.stored.svgs(id, [...iconsOf(doc)]).then((svgs) => this.drawer.picture(doc, svgs))
    const forget = () => void (this.pictures.get(id)?.svg === svg && this.pictures.delete(id))
    this.pictures.delete(id)
    this.pictures.set(id, { revision, svg })
    if (this.pictures.size > KEPT) this.pictures.delete(this.pictures.keys().next().value!)
    svg.then((drawn) => drawn.ok || forget(), forget)
    return svg
  }
}
