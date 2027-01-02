import { Injectable } from '@nestjs/common'
import { IconLibrary, idOfOwn, libraryWith } from '@chatdraw/icons'
import { fail, ok } from '../../../common/result.ts'
import { DiagramRepository } from '../../../domain/diagram/repository/diagram.repository.ts'
import { MAX_ICONS, MAX_ICON_BYTES } from '../../../domain/diagram/model/icon.ts'
import { Limits } from '../limit/limits.ts'
import { ViewDiagramUseCase } from './view-diagram.usecase.ts'

/** The built-in icons, and the ones that people uploaded to one diagram. Whoever has the edit link can add and pick them, and whoever has the view link sees them. */
@Injectable()
export class IconsUseCase {
  private readonly diagrams: DiagramRepository
  private readonly view: ViewDiagramUseCase
  private readonly limits: Limits
  private readonly builtIn: IconLibrary
  constructor(diagrams: DiagramRepository, view: ViewDiagramUseCase, limits: Limits, builtIn: IconLibrary) {
    this.diagrams = diagrams
    this.view = view
    this.limits = limits
    this.builtIn = builtIn
  }

  async search(who: string, link: string, queries: string[], limit?: number) {
    const opened = await this.view.open(who, link)
    if (!opened.ok) return opened
    const ids = (await this.diagrams.icons(opened.value.id)).map((icon) => icon.id)
    const library = ids.length ? libraryWith(ids) : this.builtIn
    return ok(queries.map((query) => library.search(query, limit)))
  }

  async svg(who: string, link: string, icon: string) {
    if (!icon.startsWith('mine:')) return this.builtIn.svg(icon)
    const opened = await this.view.open(who, link)
    return opened.ok ? (await this.diagrams.svgs(opened.value.id, [icon]))[icon] : undefined
  }

  /** Returns the id of the icon. */
  async add(who: string, link: string, name: string, svg: string) {
    if (this.limits.uploads.wait(who)) return fail('slow_down')
    const opened = await this.view.open(who, link, 'edit')
    if (!opened.ok) return opened
    const id = idOfOwn(name, svg)
    if (!id) return fail('not_svg')
    this.limits.uploads.add(who)
    const size = Buffer.byteLength(svg)
    const all = await this.diagrams.icons(opened.value.id)
    if (all.some((icon) => icon.id === id)) return ok(id)
    if (all.length >= MAX_ICONS || all.reduce((sum, icon) => sum + icon.size, size) > MAX_ICON_BYTES) return fail('full')
    await this.diagrams.addIcon(opened.value.id, { id, size }, svg)
    return ok(id)
  }
}
