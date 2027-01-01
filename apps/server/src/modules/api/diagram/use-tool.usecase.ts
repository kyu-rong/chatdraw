import { Injectable } from '@nestjs/common'
import type { AgentTool } from '@chatdraw/tools'
import { DiagramService } from '../../domain/diagram/diagram.service.ts'
import { Drawer } from '../../domain/diagram/drawer.ts'
import { Limits } from './limits.ts'

/** Runs one of the tools that every chatdraw shares on a stored diagram, and saves what it changed. */
@Injectable()
export class UseToolUseCase {
  private readonly diagrams: DiagramService
  private readonly drawer: Drawer
  private readonly limits: Limits
  constructor(diagrams: DiagramService, drawer: Drawer, limits: Limits) {
    this.diagrams = diagrams
    this.drawer = drawer
    this.limits = limits
  }

  run(who: string, tool: AgentTool, input: { diagram: string }) {
    return this.limits.open(who, input.diagram, (key) => this.diagrams.edit(key, new Date(), ({ id, doc }) => this.limits.draw(who, id, (spent) => this.drawer.edit(doc, tool.name, input, spent))))
  }
}
