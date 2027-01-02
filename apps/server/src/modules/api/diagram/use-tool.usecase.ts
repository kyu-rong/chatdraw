import { Injectable } from '@nestjs/common'
import { Session } from '@chatdraw/core'
import { IconLibrary } from '@chatdraw/icons'
import type { AgentTool } from '@chatdraw/tools'
import { DiagramService } from '../../domain/diagram/diagram.service.ts'
import { AI } from './actor.ts'

/** Runs one of the tools that every chatdraw shares on a stored diagram, and saves what it changed. */
@Injectable()
export class UseToolUseCase {
  private readonly diagrams: DiagramService
  private readonly icons: IconLibrary
  constructor(diagrams: DiagramService, icons: IconLibrary) {
    this.diagrams = diagrams
    this.icons = icons
  }

  run(tool: AgentTool, input: { diagram: string }) {
    return this.diagrams.edit(input.diagram, new Date(), async (doc) => {
      const session = new Session(doc)
      const rooms = { open: async () => session, findIcon: async (_: string, name: string) => this.icons.pick(name), library: this.icons }
      const answer = await tool.run(input, { rooms, actor: AI, urlOf: () => '' })
      return { doc: session.doc, answer }
    })
  }
}
