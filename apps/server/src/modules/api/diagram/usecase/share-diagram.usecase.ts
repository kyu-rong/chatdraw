import { Injectable } from '@nestjs/common'
import { DiagramService } from '../../../domain/diagram/service/diagram.service.ts'
import { Limits } from '../limit/limits.ts'

@Injectable()
export class ShareDiagramUseCase {
  private readonly diagrams: DiagramService
  private readonly limits: Limits
  constructor(diagrams: DiagramService, limits: Limits) {
    this.diagrams = diagrams
    this.limits = limits
  }

  /** Returns the key of the view link. */
  run(who: string, link: string) {
    return this.limits.open(who, link, (key) => this.diagrams.viewKey(key, new Date()))
  }
}
