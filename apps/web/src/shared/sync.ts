import { GONE, NEWER_FILE, applyPatches, emptyDoc, execute, unfoldedMoves, type Actor, type Change, type ClientMessage, type Command, type Doc, type ServerMessage } from '@chatdraw/core'
import { locked } from './access.ts'
import { t } from './i18n.ts'

interface Events {
  /** The document to show has changed. If change is given, another participant or the server made it. */
  doc(change?: Change): void
  cursor(actor: Actor, at?: { x: number; y: number }): void
  /** unopened: the diagram cannot be shown at all. */
  status(text: string, unopened?: boolean): void
  /** An AI is about to change the diagram. */
  drawing(): void
  chat(message: Extract<ServerMessage, { type: 'chat' }>): void
}

/**
 * Applies the user's changes on screen at once and sends them to the server.
 * Screen = document confirmed by the server + own commands not confirmed yet. The order of the server always wins.
 */
export class SyncClient {
  doc: Doc = emptyDoc()
  ready = false
  readonly self: Actor
  private confirmed: Doc = this.doc
  private pending: { txId: string; commands: Command[] }[] = []
  /** With a view link: the groups opened or closed on this screen only */
  private folds = new Map<string, boolean>()
  private socket?: WebSocket
  private retry = 0
  private room: string
  private on: Events

  constructor(room: string, userId: string, on: Events) {
    this.room = room
    this.self = { kind: 'human', id: userId, name: '' }
    this.on = on
    this.connect()
  }

  submit(...commands: Command[]) {
    execute(this.doc, commands, this.self) // An invalid command throws before it is sent.
    const tx = { txId: crypto.randomUUID(), commands }
    this.pending.push(tx)
    this.send({ type: 'submit', ...tx })
    this.refresh()
  }
  foldHere(id: string, folded: boolean) {
    this.folds.set(id, folded)
    this.refresh()
  }
  undo = () => this.send({ type: 'undo' })
  redo = () => this.send({ type: 'redo' })
  cursor = (x: number, y: number) => this.send({ type: 'cursor', x, y })

  send(message: ClientMessage) {
    if (!locked && this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message))
  }

  private refresh(change?: Change) {
    this.doc = this.pending.reduce((doc, tx) => {
      try {
        return execute(doc, tx.commands, this.self)
      } catch {
        return doc // Someone else removed the target first. The server will soon send a reject.
      }
    }, this.confirmed)
    for (const [id, folded] of this.folds) {
      const group = this.doc.groups[id]
      if (group && Boolean(group.folded) !== folded) this.doc = execute(this.doc, unfoldedMoves(this.doc, [{ type: 'update_group', id, folded }]), this.self)
    }
    this.on.doc(change)
  }

  private connect() {
    const url = new URL(`/ws/${this.room}?user=${this.self.id}`, location.href)
    url.protocol = url.protocol.replace('http', 'ws')
    const socket = (this.socket = new WebSocket(url))
    socket.onmessage = (event) => this.receive(JSON.parse(event.data) as ServerMessage)
    socket.onclose = (event) => {
      const problem = event.code === NEWER_FILE ? t().newerFile : event.code === GONE ? t().gone : event.code === 1011 ? t().cannotOpen(event.reason) : undefined
      this.on.status(problem ?? t().reconnecting, Boolean(problem))
      if (event.code === GONE) return
      // Not all at the same moment, when a server with many people starts again.
      setTimeout(() => this.connect(), Math.min(8000, 400 * 2 ** this.retry++) * (0.7 + Math.random() * 0.6))
    }
  }

  private receive(message: ServerMessage) {
    if (message.type === 'welcome') {
      this.retry = 0
      this.ready = true
      this.confirmed = message.doc
      this.on.status('')
      for (const tx of this.pending) this.send({ type: 'submit', ...tx })
      this.refresh()
    } else if (message.type === 'change') {
      this.confirmed = applyPatches(this.confirmed, message.patches)
      this.pending = this.pending.filter((tx) => tx.txId !== message.txId)
      this.refresh(message)
    } else if (message.type === 'reject') {
      this.pending = this.pending.filter((tx) => tx.txId !== message.txId)
      this.on.status({ too_large: t().tooLarge, slow_down: t().tooMany, crowded: t().tooMany, busy: t().tooMany }[message.message] ?? t().rejected)
      this.refresh()
    } else if (message.type === 'cursor') this.on.cursor(message.actor, message)
    else if (message.type === 'chat') this.on.chat(message)
    else if (message.type === 'drawing') this.on.drawing()
    else this.on.cursor(message.actor)
  }
}
