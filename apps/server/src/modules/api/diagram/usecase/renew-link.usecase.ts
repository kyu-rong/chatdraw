import { Injectable } from '@nestjs/common'
import { DiagramService } from '../../../domain/diagram/service/diagram.service.ts'
import { Limits } from '../limit/limits.ts'
import { Rooms } from '../live/rooms.ts'

@Injectable()
export class RenewLinkUseCase {
  private readonly diagrams: DiagramService
  private readonly limits: Limits
  private readonly rooms: Rooms
  constructor(diagrams: DiagramService, limits: Limits, rooms: Rooms) {
    this.diagrams = diagrams
    this.limits = limits
    this.rooms = rooms
  }

  /** Returns the key of the new edit link. */
  async run(who: string, link: string) {
    const renewed = await this.limits.open(who, link, (key) => this.diagrams.renewEditKey(key, new Date()))
    // Whoever looks through the old link may not go on.
    if (renewed.ok) this.rooms.closeEditors(renewed.value.diagram.id)
    return renewed
  }
}
