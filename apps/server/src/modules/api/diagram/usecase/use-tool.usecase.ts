import { Injectable } from '@nestjs/common'
import type { Actor } from '@chatdraw/core'
import type { AgentTool } from '@chatdraw/tools'
import { ok } from '../../../common/result.ts'
import { DiagramRepository } from '../../../domain/diagram/repository/diagram.repository.ts'
import { Drawer } from '../../../domain/diagram/gateway/drawer.ts'
import { withoutLinks } from '../../../domain/diagram/model/said.ts'
import { ChangeDiagramUseCase } from './change-diagram.usecase.ts'
import { Rooms } from '../live/rooms.ts'

/** Whose AI it is stays unknown, so everyone who may edit can undo what it did. */
const AI: Actor = { kind: 'agent', id: 'mcp', name: 'AI' }

/** Runs one of the tools that every chatdraw shares on a stored diagram, and saves what it changed. */
@Injectable()
export class UseToolUseCase {
  private readonly change: ChangeDiagramUseCase
  private readonly drawer: Drawer
  private readonly rooms: Rooms
  private readonly diagrams: DiagramRepository
  constructor(change: ChangeDiagramUseCase, drawer: Drawer, rooms: Rooms, diagrams: DiagramRepository) {
    this.change = change
    this.drawer = drawer
    this.rooms = rooms
    this.diagrams = diagrams
  }

  async run(who: string, tool: AgentTool, input: { diagram: string; changing?: boolean; request?: string; reply?: string }) {
    const { diagram, changing = true, request, reply = '' } = input
    const done = await this.change.run(
      who,
      diagram,
      AI,
      async ({ id, doc }, spent) =>
        this.drawer.edit(
          doc,
          (await this.diagrams.icons(id)).map((icon) => icon.id),
          tool.name,
          input,
          spent,
        ),
      {
        // The AI reads a diagram before it changes it, and then thinks for a while. That is what people wait for.
        changing,
        ...(request && { request }),
        after: (id, room, { steps }) => this.rooms.say(id, room, { text: withoutLinks(request ?? ''), reply: withoutLinks(reply), steps }),
      },
    )
    return done.ok ? ok(done.value.told) : done
  }
}
