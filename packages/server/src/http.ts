import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, normalize, sep } from 'node:path'
import { CommandError, clientMessageSchema, type Actor, type ClientMessage, type ServerMessage } from '@any-draw/core'
import { WebSocketServer, type WebSocket } from 'ws'
import { iconSvg, searchIcons } from './icons.ts'
import { handleMcp } from './mcp.ts'
import { ROOM_ID, Rooms } from './rooms.ts'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}

/**
 * 다른 웹사이트가 사용자의 브라우저를 통해 이 로컬 서버를 조작하지 못하게 한다.
 * Host 검사는 DNS rebinding을, Origin 검사는 교차 출처 요청을 막는다.
 */
const isLocal = (req: IncomingMessage) => {
  const host = req.headers.host ?? ''
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return false
  return !req.headers.origin || req.headers.origin === `http://${host}`
}

export async function startServer(options: { dir: string; webRoot: string; port: number }) {
  const rooms = new Rooms(options.dir)
  const agent: Actor = { kind: 'agent', id: 'agent:mcp', name: 'AI' }
  let origin = ''

  const http = createServer(async (req, res) => {
    const send = (status: number, type: string, body: string | Buffer, headers = {}) => res.writeHead(status, { 'content-type': type, 'x-content-type-options': 'nosniff', ...headers }).end(body)
    try {
      if (!isLocal(req)) return send(403, 'text/plain', 'Forbidden')
      const url = new URL(req.url ?? '/', 'http://localhost')
      if (url.pathname === '/mcp') return await handleMcp(req, res, { rooms, actor: agent, urlOf: (id) => `${origin}/d/${id}` })
      if (url.pathname === '/api/icons') return send(200, 'application/json', JSON.stringify(searchIcons(url.searchParams.get('q') ?? '', 24)))
      const icon = url.pathname.match(/^\/icons\/([a-z0-9-]+)\/([a-z0-9-]+)\.svg$/)
      if (icon) {
        const svg = iconSvg(`${icon[1]}:${icon[2]}`)
        return svg ? send(200, 'image/svg+xml', svg, { 'cache-control': 'max-age=86400' }) : send(404, 'text/plain', 'Not found')
      }
      if (url.pathname === '/') return res.writeHead(302, { location: '/d/untitled' }).end()
      const file = url.pathname.startsWith('/d/') ? 'index.html' : normalize(decodeURIComponent(url.pathname))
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

  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 })
  const members = new Map<string, Set<WebSocket>>()

  http.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const id = url.pathname.match(/^\/ws\/(.+)$/)?.[1] ?? ''
    // ponytail: 클라이언트가 자기 id를 정한다. 로컬 전용이라 충분하며, 외부에 열 때는 인증으로 바꾼다.
    const user = url.searchParams.get('user') ?? ''
    if (!isLocal(req) || !ROOM_ID.test(id) || !/^[\w-]{8,64}$/.test(user)) return void socket.destroy()
    sockets.handleUpgrade(req, socket, head, (ws) => {
      const actor: Actor = { kind: 'human', id: user, name: `손님 ${user.slice(0, 4)}` }
      join_(id, ws, actor).catch((error: Error) => ws.close(1011, error.message.slice(0, 120)))
    })
  })

  async function join_(id: string, ws: WebSocket, actor: Actor) {
    const send = (message: ServerMessage) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(message))
    const early: Buffer[] = []
    const queue = (raw: Buffer) => void early.push(raw)
    ws.on('message', queue)
    const session = await rooms.open(id)
    const peers = members.get(id) ?? new Set()
    members.set(id, peers.add(ws))
    const toPeers = (message: ServerMessage) => {
      for (const peer of peers) if (peer !== ws && peer.readyState === peer.OPEN) peer.send(JSON.stringify(message))
    }
    const unsubscribe = session.subscribe((change) => send({ type: 'change', ...change }))
    send({ type: 'welcome', self: actor, doc: session.doc, seq: session.seq })

    const receive = (raw: Buffer) => {
      let message: ClientMessage
      try {
        message = clientMessageSchema.parse(JSON.parse(raw.toString())) as unknown as ClientMessage
      } catch {
        return ws.close(1008, 'invalid message')
      }
      if (message.type === 'undo') session.undo(actor)
      else if (message.type === 'redo') session.redo(actor)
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
      peers.delete(ws)
      toPeers({ type: 'leave', actor })
    })
  }

  await new Promise<void>((resolve, reject) => http.once('error', reject).listen(options.port, '127.0.0.1', resolve))
  origin = `http://localhost:${(http.address() as AddressInfo).port}`
  return {
    origin,
    async close() {
      for (const ws of sockets.clients) ws.terminate()
      http.closeAllConnections()
      http.close()
      await rooms.flush()
    },
  }
}
