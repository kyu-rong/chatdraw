import { Injectable } from '@nestjs/common'
import { buildScene, inked, toSvg } from '@chatdraw/core'
import { IconLibrary } from '@chatdraw/icons'
import { DiagramService } from '../../domain/diagram/diagram.service.ts'

@Injectable()
export class ViewDiagramUseCase {
  private readonly diagrams: DiagramService
  private readonly icons: IconLibrary
  constructor(diagrams: DiagramService, icons: IconLibrary) {
    this.diagrams = diagrams
    this.icons = icons
  }

  /** Undefined if there is no such diagram, or not anymore */
  async run(key: string) {
    const opened = await this.diagrams.open(key, 'view', new Date())
    if (!opened.ok) return
    const { doc } = opened.value
    const svg = toSvg(buildScene(doc), (icon, ink) => {
      const found = this.icons.svg(icon)
      return found && `data:image/svg+xml,${encodeURIComponent(ink ? inked(found, ink) : found)}`
    })
    return { title: doc.meta.title, svg }
  }
}
