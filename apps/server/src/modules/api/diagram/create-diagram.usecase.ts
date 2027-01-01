import { Injectable } from '@nestjs/common'
import { Session, emptyDoc } from '@chatdraw/core'
import { describe, setUp, type startSchema } from '@chatdraw/tools'
import type { z } from 'zod'
import { DiagramService } from '../../domain/diagram/diagram.service.ts'
import { AI } from './actor.ts'

@Injectable()
export class CreateDiagramUseCase {
  private readonly diagrams: DiagramService
  constructor(diagrams: DiagramService) {
    this.diagrams = diagrams
  }

  async run(input: z.infer<typeof startSchema>) {
    const session = new Session(emptyDoc())
    setUp(session, input, AI)
    const { diagram, keys } = await this.diagrams.create(session.doc, new Date())
    return { keys, contents: describe(diagram.doc) }
  }
}
