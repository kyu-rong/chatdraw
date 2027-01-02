import { Logger } from '@nestjs/common'
import type { Actor, Command, Doc, VersionInfo } from '@chatdraw/core'
import { fail, ok, type Result } from '../../../common/result.ts'
import type { Diagram } from '../../../domain/diagram/model/diagram.ts'
import { DiagramService } from '../../../domain/diagram/service/diagram.service.ts'
import { Drawer, type Spent } from '../../../domain/diagram/gateway/drawer.ts'
import { Versions } from '../../../domain/diagram/service/versions.service.ts'
import type { Usage } from '../../../domain/usage/service/usage.service.ts'
import { Limits } from '../limit/limits.ts'
import { Rooms, type Room } from '../live/rooms.ts'

/** Changes to one diagram that may wait for each other */
const MOST_WAITING = 50
/** After this long without changes, the next one starts new work, and what was there before is kept as a version. */
const PAUSE = 3 * 60_000

/** Every change to a diagram goes through here, from people and from AI, so that it is saved first and then shown to everyone. */
export class ChangeDiagramUseCase {
  private readonly diagrams: DiagramService
  private readonly drawer: Drawer
  private readonly limits: Limits
  private readonly rooms: Rooms
  private readonly versions: Versions
  private readonly usage: Usage
  private readonly logger = new Logger(ChangeDiagramUseCase.name)
  constructor(diagrams: DiagramService, drawer: Drawer, limits: Limits, rooms: Rooms, versions: Versions, usage: Usage) {
    this.diagrams = diagrams
    this.drawer = drawer
    this.limits = limits
    this.rooms = rooms
    this.versions = versions
    this.usage = usage
  }

  /** after runs before the next change, with what draw answered. why is the reason to keep what was there before, whatever it is. */
  async run<T, F extends string>(
    who: string,
    link: string,
    actor: Actor,
    draw: (diagram: Diagram, spent: Spent) => Promise<Result<{ doc: Doc; answer: T }, F>>,
    options: { changing?: boolean; request?: string; txId?: string; why?: VersionInfo['why']; after?: (id: string, room: Room, answer: T) => Promise<void> } = {},
  ) {
    return this.limits.open(who, link, async (key) => {
      const opened = await this.diagrams.open(key, 'edit', new Date())
      if (!opened.ok) return opened
      const { id } = opened.value
      if (options.changing) this.rooms.drawing(opened.value)
      const room = this.rooms.open(opened.value)
      if (room.waiting >= MOST_WAITING) return fail('busy')
      return room.next(async () => {
        const result = await this.diagrams.edit(key, new Date(), (diagram) => this.limits.draw(who, id, (spent) => draw(diagram, spent)))
        if (!result.ok) return result
        const { answer, change } = result.value
        if (change) {
          room.session.restore(actor, change.after.doc, options)
          await this.keep(room, change.before, actor, options)
          await options.after?.(id, room, answer)
        }
        return ok(answer)
      })
    })
  }

  submit(who: string, link: string, actor: Actor, commands: Command[], txId: string) {
    return this.run(who, link, actor, ({ doc }, spent) => this.drawer.submit(doc, commands, actor, spent), { txId })
  }

  async step(who: string, link: string, actor: Actor, way: 'undo' | 'redo') {
    return this.limits.open(who, link, async (key) => {
      const opened = await this.diagrams.open(key, 'edit', new Date())
      if (!opened.ok) return opened
      const { id } = opened.value
      const room = this.rooms.open(opened.value)
      const { session } = room
      if (room.waiting >= MOST_WAITING) return fail('busy')
      return room.next(async () => {
        if (!session[way](actor)) return ok(undefined)
        // It is already on every screen, so if it cannot be saved, everyone goes back to what is stored.
        let saved = false
        try {
          const result = await this.diagrams.edit(key, new Date(), async () => ok({ doc: session.doc, answer: undefined }))
          saved = result.ok
          if (!result.ok) return result
          if (result.value.change) await this.keep(room, result.value.change.before, actor)
          return ok(undefined)
        } finally {
          if (!saved) this.rooms.reset(id)
        }
      })
    })
  }

  /** Counts the change, and keeps what was there before new work or a new request to an AI. The change itself is saved by now, so a failure here must not take it back. */
  private async keep(room: Room, before: Diagram, actor: Actor, { request, why }: { request?: string; why?: VersionInfo['why'] } = {}) {
    this.usage.add(actor.kind === 'agent' ? 'edit_ai' : 'edit_hand', before.id)
    const asked = actor.kind === 'agent' && room.asked !== request
    room.asked = actor.kind === 'agent' ? request : undefined
    const reason = why ?? (asked ? 'ai' : Date.now() - before.changedAt.getTime() > PAUSE ? 'pause' : undefined)
    if (!reason) return
    await this.versions.keep(before, reason).catch((error: Error) => this.logger.error('Failed to keep a version', error.stack))
  }
}
