import { Injectable } from '@nestjs/common'
import { DiagramService } from '../../domain/diagram/diagram.service.ts'
import { Limits } from './limits.ts'

@Injectable()
export class RenewLinkUseCase {
  private readonly diagrams: DiagramService
  private readonly limits: Limits
  constructor(diagrams: DiagramService, limits: Limits) {
    this.diagrams = diagrams
    this.limits = limits
  }

  /** Returns the key of the new edit link. */
  run(who: string, link: string) {
    return this.limits.open(who, link, (key) => this.diagrams.renewEditKey(key, new Date()))
  }
}
