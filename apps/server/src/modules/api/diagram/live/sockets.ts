import type { IncomingMessage, Server } from 'node:http'
import type { Duplex } from 'node:stream'
import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common'
import { HttpAdapterHost } from '@nestjs/core'
import { CommandError, GONE, clientMessageSchema, type Actor, type ClientMessage, type ServerMessage } from '@chatdraw/core'
import { WebSocketServer, type WebSocket } from 'ws'
import { Limiter } from '../../../common/limiter.ts'
import { ChangeDiagramUseCase } from '../usecase/change-diagram.usecase.ts'
import { Usage } from '../../../domain/usage/service/usage.service.ts'
import { Limits } from '../limit/limits.ts'
import { Rooms, type Member } from './rooms.ts'
import { ViewDiagramUseCase } from '../usecase/view-diagram.usecase.ts'
import { whoIs } from '../limit/who.ts'

/** Some proxies close a connection that is silent, and someone whose network is gone never says goodbye. */
const BEAT = 25_000
/** More than this waiting for one slow reader is thrown away with the connection. It connects again and gets the latest. */
const MAX_WAITING = 2_000_000

/** The connection of each open page. It speaks the same messages as the server that runs on someone's own computer, so the editor is the same. */
@Injectable()
export class Sockets implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(Sockets.name)
  private readonly server = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 })
  private readonly alive = new WeakSet<WebSocket>()
  private readonly timer = setInterval(() => this.beat(), BEAT).unref()
  private readonly http: HttpAdapterHost
  private readonly change: ChangeDiagramUseCase
  private readonly view: ViewDiagramUseCase
  private readonly rooms: Rooms
  private readonly limits: Limits
  private readonly usage: Usage
  constructor(http: HttpAdapterHost, change: ChangeDiagramUseCase, view: ViewDiagramUseCase, rooms: Rooms, limits: Limits, usage: Usage) {
    this.http = http
    this.change = change
    this.view = view
    this.rooms = rooms
    this.limits = limits
    this.usage = usage
  }

  onApplicationBootstrap() {
    const server = this.http.httpAdapter.getHttpServer() as Server
    server.on('upgrade', (req, socket, head) => {
      socket.on('error', () => socket.destroy())
      this.accept(req, socket, head).catch((error: Error) => {
        this.logger.error('Failed to open a connection', error.stack)
        socket.destroy()
      })
    })
  }
  onApplicationShutdown() {
    clearInterval(this.timer)
    for (const ws of this.server.clients) ws.terminate()
  }

  private async accept(req: IncomingMessage, socket: Duplex, head: Buffer) {
    const who = whoIs({ headers: req.headers, ip: req.socket.remoteAddress ?? '' })
    const { pathname, searchParams } = new URL(req.url ?? '/', 'http://localhost')
    const key = /^\/ws\/([\w-]+)$/.exec(pathname)?.[1]
    // Everyone who may edit could take the id of someone else and undo their work. They could also just delete it, so that gives them nothing.
    const user = /^[\w-]{1,64}$/.exec(searchParams.get('user') ?? '')?.[0]
    if (!key || !user || this.limits.requests.wait(who)) return void socket.destroy()
    this.limits.requests.add(who)
    const editable = await this.view.open(who, key, 'edit')
    const access = editable.ok ? 'edit' : 'view'
    const found = editable.ok || editable.reason !== 'view_only' ? editable : await this.view.open(who, key)
    if (!found.ok && found.reason !== 'not_found') return void socket.destroy()
    if (found.ok) await this.rooms.said(found.value.id, this.rooms.open(found.value))
    if (socket.destroyed) return
    this.server.handleUpgrade(req, socket, head, (ws) => {
      ws.on('error', () => ws.terminate())
      // A page cannot read why a connection was refused, only why it was closed.
      if (!found.ok) return ws.close(GONE)
      if (!this.limits.watch(who, ws)) return ws.close(1013)
      const actor: Actor = { kind: 'human', id: user, name: user.slice(0, 4) }
      const member: Member = {
        access,
        actor,
        send: (message) => this.send(ws, message),
        close: (gone) => ws.close(gone ? GONE : 1012),
      }
      const room = this.rooms.open(found.value)
      const leave = this.rooms.join(room, member)
      // Here and not where the page is sent, because the robots that preview links never get this far.
      this.usage.add('open', found.value.id)
      this.usage.visit(who, req.headers['user-agent'])
      this.alive.add(ws)
      ws.on('pong', () => this.alive.add(ws))
      ws.on('close', leave)
      const messages = new Limiter(600, 10_000)
      ws.on('message', (raw: Buffer) => {
        messages.add('')
        if (access === 'view' || messages.wait('')) return ws.close(1008)
        let message: ClientMessage
        try {
          message = clientMessageSchema.parse(JSON.parse(raw.toString())) as unknown as ClientMessage
        } catch {
          return ws.close(1008, 'invalid message')
        }
        if (message.type === 'cursor') room.tell({ type: 'cursor', actor, x: message.x, y: message.y }, member)
        else void this.edit(who, key, member, message)
      })
    })
  }

  private async edit(who: string, key: string, { actor, send }: Member, message: ClientMessage) {
    try {
      if (this.limits.edits.wait(who)) return void (message.type === 'submit' && send({ type: 'reject', txId: message.txId, message: 'slow_down' }))
      this.limits.edits.add(who)
      if (message.type === 'undo' || message.type === 'redo') await this.change.step(who, key, actor, message.type)
      else if (message.type === 'submit') {
        const done = await this.change.submit(who, key, actor, message.commands, message.txId)
        // Without an answer the page would show the change as if it were saved.
        if (!done.ok) send({ type: 'reject', txId: message.txId, message: done.reason })
      }
    } catch (error) {
      if (!(error instanceof CommandError)) this.logger.error('Failed to change a diagram', (error as Error).stack)
      if (message.type === 'submit') send({ type: 'reject', txId: message.txId, message: error instanceof CommandError ? error.message : 'internal error' })
    }
  }

  private send(ws: WebSocket, message: ServerMessage) {
    if (ws.readyState !== ws.OPEN) return
    if (ws.bufferedAmount > MAX_WAITING) ws.terminate()
    else ws.send(JSON.stringify(message))
  }
  private beat() {
    for (const ws of this.server.clients) {
      if (!this.alive.delete(ws)) ws.terminate()
      else ws.ping()
    }
  }
}
