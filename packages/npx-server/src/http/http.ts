import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, normalize, sep } from 'node:path'
import { CommandError, MAX_IMAGES, MAX_IMAGE_LENGTH, NEWER_FILE, clientMessageSchema, inked, type Actor, type ClientMessage, type ServerMessage } from '@chatdraw/core'
import type { IconLibrary } from '@chatdraw/icons'
import { actions, topics } from '@chatdraw/people'
import { WebSocketServer, type WebSocket } from 'ws'
import { aiStatus, logins, type Ai } from '../ai/ai.ts'
import { Chat } from '../ai/chat.ts'
import { NewerFile, ROOM_ID, Rooms } from '../rooms/rooms.ts'
import { USER_ID, handleDiagrams } from './diagrams.ts'
import { handleMcp } from './mcp.ts'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}

/** Keeps a user's SVG from running scripts or calling other addresses, even when its address is opened directly. */
const ICON_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox"

/**
 * Keeps other websites from controlling this local server through the user's browser.
 * The Host check blocks DNS rebinding, and the Origin check blocks cross-origin requests.
 */
const isLocal = (req: IncomingMessage) => {
  const host = req.headers.host ?? ''
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return false
  return !req.headers.origin || req.headers.origin === `http://${host}`
}

async function readJson(req: IncomingMessage, limit = 10_000): Promise<unknown> {
  let body = ''
  for await (const chunk of req) if ((body += chunk).length > limit) return
  try {
    return JSON.parse(body)
  } catch {
    return
  }
}

export async function startServer(options: { dir: string; webRoot: string; port: number; ai: Ai; icons: IconLibrary; version?: string; origin?: string | undefined }) {
  const { ai } = options
  const rooms = new Rooms(options.dir, options.icons)
  const agent: Actor = { kind: 'agent', id: 'agent:mcp', name: 'AI' }
  let origin = ''
  const urlOf = (id: string) => `${origin}/d/${id}`
  const chats = new Map<string, Promise<Chat>>()

  const http = createServer(async (req, res) => {
    const send = (status: number, type: string, body: string | Buffer, headers = {}) => res.writeHead(status, { 'content-type': type, 'x-content-type-options': 'nosniff', ...headers }).end(body)
    try {
      if (!isLocal(req)) return send(403, 'text/plain', 'Forbidden')
      const url = new URL(req.url ?? '/', 'http://localhost')
      if (url.pathname === '/api/version') return send(200, 'text/plain', options.version ?? '', { 'cache-control': 'no-store' })
      if (url.pathname === '/mcp') return await handleMcp(req, res, { rooms, actor: agent, urlOf }, options.version ?? '0.0.0')
      if (url.pathname === '/api/icons' && req.method === 'POST') {
        const { name, svg } = ((await readJson(req, 500_000)) ?? {}) as { name?: unknown; svg?: unknown }
        const id = typeof name === 'string' && typeof svg === 'string' ? rooms.library.own.add(name, svg) : undefined
        return id ? send(200, 'application/json', JSON.stringify(id)) : send(400, 'text/plain', 'Not an SVG')
      }
      const named = url.pathname === '/api/icons' && url.searchParams.get('name')
      if (named) return send(200, 'application/json', JSON.stringify(rooms.library.pick(named) ?? null))
      if (url.pathname === '/api/icons') return send(200, 'application/json', JSON.stringify(rooms.library.search(url.searchParams.get('q') ?? '', 24)))
      if (url.pathname === '/api/people') return send(200, 'application/json', JSON.stringify({ actions: actions(), topics }))
      if (url.pathname === '/api/ai' && req.method === 'GET') return send(200, 'application/json', JSON.stringify(await aiStatus(ai)), { 'cache-control': 'no-store' })
      const account = url.pathname.match(/^\/api\/ai\/login\/([a-z]+)$/)?.[1]
      if (account) {
        if (!Object.hasOwn(logins, account)) return send(404, 'text/plain', 'Not found')
        try {
          if (req.method === 'POST') return send(200, 'application/json', JSON.stringify({ url: await ai.login(account) }))
          // Holds the response until the login ends.
          await ai.loggingIn.get(account)?.done
          return send(200, 'application/json', JSON.stringify(await aiStatus(ai)), { 'cache-control': 'no-store' })
        } catch (error) {
          return send(400, 'text/plain', (error as Error).message.slice(0, 300))
        }
      }
      const provider = url.pathname.match(/^\/api\/ai\/keys\/([a-z]+)$/)?.[1]
      if (provider) {
        if (!Object.hasOwn(ai.offered, provider)) return send(404, 'text/plain', 'Not found')
        if (req.method === 'DELETE') await ai.credentials.delete(provider)
        else if (req.method === 'PUT') {
          const key = ((await readJson(req)) as { key?: unknown } | undefined)?.key
          // sk-ant-oat is the login token of a Claude subscription. Using it in other products is not allowed, so it is refused.
          if (typeof key !== 'string' || !/^[\x21-\x7e]{8,500}$/.test(key) || key.startsWith('sk-ant-oat')) return send(400, 'text/plain', 'Invalid key')
          await ai.credentials.modify(provider, async () => ({ type: 'api_key', key }))
        } else return send(405, 'text/plain', 'Method not allowed')
        return send(200, 'application/json', JSON.stringify(await aiStatus(ai)))
      }
      const icon = url.pathname.match(/^\/icons\/([^/]+)\/([^/]+)$/)
      if (icon) {
        const svg = ROOM_ID.test(icon[1]!) ? await rooms.icon(icon[1]!, decodeURIComponent(icon[2]!)) : undefined
        const ink = url.searchParams.get('ink')
        return svg
          ? send(200, 'image/svg+xml', ink && /^[0-9a-f]{6}$/.test(ink) ? inked(svg, `#${ink}`) : svg, { 'cache-control': 'max-age=86400', 'content-security-policy': ICON_POLICY })
          : send(404, 'text/plain', 'Not found')
      }
      const reply = await handleDiagrams(rooms, req.method ?? 'GET', url, () => readJson(req), ICON_POLICY)
      if (reply) return send(reply.status ?? 200, reply.type ?? 'text/plain', reply.body ?? '', reply.headers)
      const file = url.pathname === '/' ? 'home.html' : url.pathname.startsWith('/d/') ? 'index.html' : normalize(decodeURIComponent(url.pathname))
      const path = join(options.webRoot, file)
      if (!path.startsWith(options.webRoot + sep)) return send(404, 'text/plain', 'Not found')
      return send(200, TYPES[extname(path)] ?? 'application/octet-stream', await readFile(path))
    } catch (error) {
      if (res.headersSent) return void res.end()
      const missing = (error as NodeJS.ErrnoException).code === 'ENOENT'
      if (!missing) console.error(error)
      send(missing ? 404 : 500, 'text/plain', missing ? 'Not found' : 'Internal error')
    }
  })

  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 + MAX_IMAGES * MAX_IMAGE_LENGTH })
  const members = new Map<string, Set<WebSocket>>()

  http.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const id = url.pathname.match(/^\/ws\/(.+)$/)?.[1] ?? ''
    // ponytail: clients choose their own id. That is enough for local use, and authentication must replace it before opening to others.
    const user = url.searchParams.get('user') ?? ''
    if (!isLocal(req) || !ROOM_ID.test(id) || !USER_ID.test(user)) return void socket.destroy()
    sockets.handleUpgrade(req, socket, head, (ws) => {
      const actor: Actor = { kind: 'human', id: user, name: user.slice(0, 4) }
      join_(id, ws, actor).catch((error: Error) => ws.close(error instanceof NewerFile ? NEWER_FILE : 1011, error.message.slice(0, 120)))
    })
  })

  async function join_(id: string, ws: WebSocket, actor: Actor) {
    const send = (message: ServerMessage) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(message))
    const early: Buffer[] = []
    const queue = (raw: Buffer) => void early.push(raw)
    ws.on('message', queue)
    const session = await rooms.open(id)
    const opened = chats.get(id) ?? Chat.open(ai, id, { rooms, urlOf, actor: agent }, options.dir)
    chats.set(id, opened)
    const chat = await opened
    const peers = members.get(id) ?? new Set()
    members.set(id, peers.add(ws))
    const toPeers = (message: ServerMessage) => {
      for (const peer of peers) if (peer !== ws && peer.readyState === peer.OPEN) peer.send(JSON.stringify(message))
    }
    const unsubscribe = session.subscribe((change) => send({ type: 'change', ...change }))
    send({ type: 'welcome', self: actor, doc: session.doc, seq: session.seq })

    const leaveChat = chat.subscribe(send)

    const receive = (raw: Buffer) => {
      let message: ClientMessage
      try {
        message = clientMessageSchema.parse(JSON.parse(raw.toString())) as unknown as ClientMessage
      } catch {
        return ws.close(1008, 'invalid message')
      }
      if (message.type === 'undo') session.undo(actor)
      else if (message.type === 'redo') session.redo(actor)
      else if (message.type === 'chat') chat.send(message, actor)
      else if (message.type === 'chat_stop') chat.stop()
      else if (message.type === 'chat_reset') chat.reset()
      else if (message.type === 'cursor') toPeers({ type: 'cursor', actor, x: message.x, y: message.y })
      else {
        try {
          session.submit(actor, message.commands, { txId: message.txId })
        } catch (error) {
          if (!(error instanceof CommandError)) console.error(error)
          send({ type: 'reject', txId: message.txId, message: error instanceof CommandError ? error.message : 'internal error' })
        }
      }
    }
    ws.off('message', queue).on('message', receive)
    early.forEach(receive)
    ws.on('close', () => {
      unsubscribe()
      leaveChat()
      peers.delete(ws)
      toPeers({ type: 'leave', actor })
    })
  }

  await new Promise<void>((resolve, reject) => http.once('error', reject).listen(options.port, '127.0.0.1', resolve))
  origin = options.origin ?? `http://localhost:${(http.address() as AddressInfo).port}`
  return {
    origin,
    async close() {
      const saved = Promise.all([...chats.values()].map(async (chat) => (await chat).close()))
      for (const { stop } of ai.loggingIn.values()) stop.abort()
      for (const ws of sockets.clients) ws.terminate()
      http.closeAllConnections()
      http.close()
      await saved
      await rooms.flush()
    },
  }
}
