import type { OnApplicationShutdown } from '@nestjs/common'
import { Session, type Actor, type ChatItem, type ServerMessage } from '@chatdraw/core'
import type { Diagram } from '../../../domain/diagram/model/diagram.ts'
import type { DiagramRepository } from '../../../domain/diagram/repository/diagram.repository.ts'
import { addSaid, type Said } from '../../../domain/diagram/model/said.ts'
import type { Access } from '../../../domain/diagram/model/share-key.ts'

/** Someone who has the diagram open */
export interface Member {
  access: Access
  actor: Actor
  send(message: ServerMessage): void
  /** gone: the link does not work anymore. Otherwise the page connects again. */
  close(gone: boolean): void
}

/** How long someone who opens the page still sees that an AI is about to change the diagram */
const RECENT = 120_000
/** Changes that can be undone. They stay for a while after everyone has left. */
const HISTORY = 50
const IDLE = 60 * 60_000
const MOST_IDLE = 200

/** A diagram that is open or was open lately: who is there, and what can be undone. The database has the diagram itself. */
export class Room {
  readonly members = new Set<Member>()
  readonly session: Session
  said?: Said[]
  drawing = 0
  /** The request of the AI that made the last change. Empty after a change by a person. */
  asked: string | undefined
  used = Date.now()
  /** Changes that are running or waiting */
  waiting = 0
  private last: Promise<unknown> = Promise.resolve()

  constructor(diagram: Diagram) {
    this.session = new Session(diagram.doc, HISTORY)
    this.session.subscribe((change) => {
      if (change.actor.kind === 'agent') this.drawing = 0
      this.tell({ type: 'change', ...change })
    })
  }

  tell(message: ServerMessage, except?: Member) {
    for (const member of this.members) if (member !== except) member.send(message)
  }

  /** One change after the other, so that everyone sees them in the order they were saved. */
  async next<T>(work: () => Promise<T>): Promise<T> {
    this.waiting++
    const mine = this.last.then(work)
    this.last = mine.catch(() => {})
    try {
      return await mine
    } finally {
      this.waiting--
      this.used = Date.now()
    }
  }
}

/** ponytail: only knows who is connected to this server. Several servers would need to tell each other, for example with LISTEN and NOTIFY of Postgres. */
export class Rooms implements OnApplicationShutdown {
  private readonly rooms = new Map<string, Room>()
  private readonly timer = setInterval(() => this.clean(), 60_000).unref()
  private readonly diagrams: DiagramRepository
  constructor(diagrams: DiagramRepository) {
    this.diagrams = diagrams
  }

  open(diagram: Diagram) {
    const room = this.rooms.get(diagram.id) ?? new Room(diagram)
    room.used = Date.now()
    // The ones used last come last.
    this.rooms.delete(diagram.id)
    this.rooms.set(diagram.id, room)
    if (this.rooms.size > MOST_IDLE) this.clean()
    return room
  }

  /** What was asked before. It is loaded once, and then kept up to date here. */
  async said(id: string, room: Room) {
    const said = room.said ?? (await this.diagrams.said(id))
    return (room.said ??= said)
  }

  join(room: Room, member: Member) {
    room.members.add(member)
    const { doc, seq } = room.session
    if (member.access === 'edit') member.send({ type: 'chat', from: 0, items: (room.said ?? []).flatMap(itemsOf), busy: false })
    member.send({ type: 'welcome', self: member.actor, doc, seq })
    if (Date.now() - room.drawing < RECENT) member.send({ type: 'drawing' })
    return () => {
      room.members.delete(member)
      room.used = Date.now()
      room.tell({ type: 'leave', actor: member.actor })
    }
  }

  /** The AI is about to change the diagram, or is changing it. */
  drawing(diagram: Diagram) {
    const room = this.open(diagram)
    room.drawing = Date.now()
    room.tell({ type: 'drawing' })
  }

  /** Shows what was asked to everyone who may edit, and keeps it. Whoever only has the view link never gets it. */
  async say(id: string, room: Room, said: Said) {
    const before = await this.said(id, room)
    const all = (room.said = addSaid(before, said))
    const from = all.length < before.length || all[0]?.text !== before[0]?.text ? 0 : all.length - 1
    for (const member of room.members) if (member.access === 'edit') member.send({ type: 'chat', from: from * 3, items: all.slice(from).flatMap(itemsOf), busy: false })
    await this.diagrams.keepSaid(id, all)
  }

  /** Everyone who came through the edit link has to come again, which only works with the new one. */
  closeEditors(id: string) {
    for (const member of this.rooms.get(id)?.members ?? []) if (member.access === 'edit') member.close(true)
  }
  /** What is here and what is stored may differ, so everyone starts again from what is stored. */
  reset(id: string) {
    const room = this.rooms.get(id)
    this.rooms.delete(id)
    for (const member of room?.members ?? []) member.close(false)
  }

  onApplicationShutdown() {
    clearInterval(this.timer)
    for (const id of [...this.rooms.keys()]) this.reset(id)
  }

  private clean() {
    let extra = this.rooms.size - MOST_IDLE
    for (const [id, room] of this.rooms) {
      if (room.members.size || room.waiting) continue
      if (extra <= 0 && Date.now() - room.used < IDLE) break
      this.rooms.delete(id)
      extra--
    }
  }
}

/** Always three, so that the place of a request in the list is known. */
const itemsOf = ({ text, reply, steps }: Said): ChatItem[] => [
  { role: 'user', text },
  { role: 'tool', name: 'edit_diagram', state: 'done', steps },
  { role: 'assistant', text: reply },
]
