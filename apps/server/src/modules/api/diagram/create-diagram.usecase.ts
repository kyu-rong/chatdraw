import { Injectable } from '@nestjs/common'
import { Session, emptyDoc, type Actor } from '@chatdraw/core'
import { describe, setUp, type startSchema } from '@chatdraw/tools'
import type { z } from 'zod'
import { fail, ok } from '../../common/result.ts'
import { DiagramService } from '../../domain/diagram/diagram.service.ts'
import { Limits } from './limits.ts'

const AI: Actor = { kind: 'agent', id: 'mcp', name: 'AI' }

@Injectable()
export class CreateDiagramUseCase {
  private readonly diagrams: DiagramService
  private readonly limits: Limits
  constructor(diagrams: DiagramService, limits: Limits) {
    this.diagrams = diagrams
    this.limits = limits
  }

  async run(who: string, input: z.infer<typeof startSchema>) {
    if (this.limits.created.wait(who)) return fail('slow_down')
    this.limits.created.add(who)
    const session = new Session(emptyDoc())
    setUp(session, input, AI)
    const { diagram, keys } = await this.diagrams.create(session.doc, new Date())
    return ok({ keys, contents: describe(diagram.doc) })
  }
}
