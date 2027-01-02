import type { Actor, Command, Doc } from '@chatdraw/core'
import { fail, ok, type Result } from '../../common/result.ts'
import { DiagramService } from '../../domain/diagram/diagram.service.ts'
import { Drawer, type Spent } from '../../domain/diagram/drawer.ts'
import { Limits } from './limits.ts'
import { Rooms, type Room } from './rooms.ts'

/** Changes to one diagram that may wait for each other */
const MOST_WAITING = 50

/** Every change to a diagram goes through here, from people and from AI, so that it is saved first and then shown to everyone. */
export class ChangeDiagramUseCase {
  private readonly diagrams: DiagramService
  private readonly drawer: Drawer
  private readonly limits: Limits
  private readonly rooms: Rooms
  constructor(diagrams: DiagramService, drawer: Drawer, limits: Limits, rooms: Rooms) {
    this.diagrams = diagrams
    this.drawer = drawer
    this.limits = limits
    this.rooms = rooms
  }

  /** after runs before the next change, with what draw answered. */
  async run<T, F extends string>(
    who: string,
    link: string,
    actor: Actor,
    draw: (doc: Doc, spent: Spent) => Promise<Result<{ doc: Doc; answer: T }, F>>,
    options: { changing?: boolean; request?: string; txId?: string; after?: (id: string, room: Room, answer: T) => Promise<void> } = {},
  ) {
    return this.limits.open(who, link, async (key) => {
      const opened = await this.diagrams.open(key, 'edit', new Date())
      if (!opened.ok) return opened
      const { id } = opened.value
      if (options.changing) this.rooms.drawing(opened.value)
      const room = this.rooms.open(opened.value)
      if (room.waiting >= MOST_WAITING) return fail('busy')
      return room.next(async () => {
        const result = await this.diagrams.edit(key, new Date(), ({ doc }) => this.limits.draw(who, id, (spent) => draw(doc, spent)))
        if (!result.ok) return result
        const { answer, changed } = result.value
        if (changed) {
          room.session.restore(actor, changed.doc, options)
          await options.after?.(id, room, answer)
        }
        return ok(answer)
      })
    })
  }

  submit(who: string, link: string, actor: Actor, commands: Command[], txId: string) {
    return this.run(who, link, actor, (doc, spent) => this.drawer.submit(doc, commands, actor, spent), { txId })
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
          return result.ok ? ok(undefined) : result
        } finally {
          if (!saved) this.rooms.reset(id)
        }
      })
    })
  }
}
