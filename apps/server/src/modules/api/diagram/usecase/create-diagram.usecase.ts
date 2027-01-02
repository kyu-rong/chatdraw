import { Injectable } from '@nestjs/common'
import { Session, emptyDoc, type Actor } from '@chatdraw/core'
import { describe, setUp, type startSchema } from '@chatdraw/tools'
import type { z } from 'zod'
import { fail, ok } from '../../../common/result.ts'
import { DiagramService } from '../../../domain/diagram/service/diagram.service.ts'
import { Usage } from '../../../domain/usage/service/usage.service.ts'
import { Limits } from '../limit/limits.ts'
import { Rooms } from '../live/rooms.ts'

const AI: Actor = { kind: 'agent', id: 'mcp', name: 'AI' }

@Injectable()
export class CreateDiagramUseCase {
  private readonly diagrams: DiagramService
  private readonly limits: Limits
  private readonly rooms: Rooms
  private readonly usage: Usage
  constructor(diagrams: DiagramService, limits: Limits, rooms: Rooms, usage: Usage) {
    this.diagrams = diagrams
    this.limits = limits
    this.rooms = rooms
    this.usage = usage
  }

  /** Without input it stays empty, and whoever opens it picks a structure. */
  async run(who: string, input?: z.infer<typeof startSchema>) {
    if (this.limits.created.wait(who)) return fail('slow_down')
    this.limits.created.add(who)
    const session = new Session(emptyDoc())
    if (input) setUp(session, input, AI)
    const { diagram, keys } = await this.diagrams.create(session.doc, new Date())
    this.usage.add(input ? 'create_ai' : 'create_blank', diagram.id)
    if (input) this.rooms.drawing(diagram)
    return ok({ keys, contents: describe(diagram.doc) })
  }
}
