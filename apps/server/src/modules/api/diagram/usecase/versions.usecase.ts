import { Injectable } from '@nestjs/common'
import { iconsOf, type Actor } from '@chatdraw/core'
import { fail, ok } from '../../../common/result.ts'
import { DiagramRepository } from '../../../domain/diagram/repository/diagram.repository.ts'
import { Drawer } from '../../../domain/diagram/gateway/drawer.ts'
import { Versions } from '../../../domain/diagram/service/versions.service.ts'
import { ChangeDiagramUseCase } from './change-diagram.usecase.ts'
import { Limits } from '../limit/limits.ts'
import { Rooms } from '../live/rooms.ts'
import { ViewDiagramUseCase } from './view-diagram.usecase.ts'

/** Earlier states of a diagram. All of it needs the edit link, because an earlier state may hold what was taken out before sharing the view link. */
@Injectable()
export class VersionsUseCase {
  private readonly diagrams: DiagramRepository
  private readonly versions: Versions
  private readonly view: ViewDiagramUseCase
  private readonly change: ChangeDiagramUseCase
  private readonly rooms: Rooms
  private readonly drawer: Drawer
  private readonly limits: Limits
  constructor(diagrams: DiagramRepository, versions: Versions, view: ViewDiagramUseCase, change: ChangeDiagramUseCase, rooms: Rooms, drawer: Drawer, limits: Limits) {
    this.diagrams = diagrams
    this.versions = versions
    this.view = view
    this.change = change
    this.rooms = rooms
    this.drawer = drawer
    this.limits = limits
  }

  async list(who: string, link: string) {
    const opened = await this.view.open(who, link, 'edit')
    return opened.ok ? ok(await this.diagrams.versions(opened.value.id)) : opened
  }

  /** Keeps the diagram as it is now under a name. */
  async name(who: string, link: string, name: string) {
    if (this.limits.edits.wait(who)) return fail('slow_down')
    this.limits.edits.add(who)
    const opened = await this.view.open(who, link, 'edit')
    if (!opened.ok) return opened
    return this.rooms.open(opened.value).next(async () => {
      const latest = await this.view.open(who, link, 'edit')
      return latest.ok ? this.versions.keep(latest.value, 'named', { name, now: new Date() }) : latest
    })
  }

  async restore(who: string, link: string, at: number, actor: Actor) {
    const found = await this.find(who, link, at)
    return found.ok ? this.change.run(who, link, actor, async () => ok({ doc: found.value.doc, answer: undefined }), { why: 'restore' }) : found
  }

  async picture(who: string, link: string, at: number) {
    const found = await this.find(who, link, at)
    if (!found.ok) return found
    const { id, doc } = found.value
    const svgs = await this.diagrams.svgs(id, [...iconsOf(doc)])
    return this.limits.draw(who, id, (spent) => this.drawer.picture(doc, svgs, spent))
  }

  private async find(who: string, link: string, at: number) {
    const opened = await this.view.open(who, link, 'edit')
    if (!opened.ok) return opened
    const doc = await this.diagrams.version(opened.value.id, at)
    return doc ? ok({ id: opened.value.id, doc }) : fail('not_found')
  }
}
