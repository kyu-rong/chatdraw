import type { Actor } from '@chatdraw/core'
import { ROOM_ID, newId, type Rooms } from '../rooms/rooms.ts'

type Reply = { status?: number; type?: string; body?: string; headers?: Record<string, string> }
const json = (value: unknown): Reply => ({ type: 'application/json', body: JSON.stringify(value), headers: { 'cache-control': 'no-store' } })
const bad = (status: number, body: string): Reply => ({ status, body })

/** Diagram list, previews and versions. Returns undefined for addresses not handled here. */
export async function handleDiagrams(rooms: Rooms, method: string, url: URL, readBody: () => Promise<unknown>, imagePolicy: string): Promise<Reply | undefined> {
  if (url.pathname === '/new') return { status: 302, headers: { location: `/d/${newId()}`, 'cache-control': 'no-store' } }
  if (url.pathname === '/api/diagrams') return json(await rooms.list())

  const picture = url.pathname.match(/^\/thumbs\/([^/]+?)(?:\/(\d+))?\.svg$/)
  if (picture) {
    if (!ROOM_ID.test(picture[1]!)) return bad(404, 'Not found')
    const body = await rooms.picture(picture[1]!, picture[2] ? Number(picture[2]) : undefined)
    // The address contains the time of the last change, so it can be cached for long.
    return { type: 'image/svg+xml', body, headers: { 'cache-control': 'private, max-age=31536000', 'content-security-policy': imagePolicy } }
  }

  const [, id, at] = url.pathname.match(/^\/api\/diagrams\/([^/]+)\/versions(?:\/(\d+)\/restore)?$/) ?? []
  if (!id) return
  if (!ROOM_ID.test(id)) return bad(404, 'Not found')
  if (method === 'GET' && !at) return json(await rooms.versions(id))
  if (method !== 'POST') return bad(405, 'Method not allowed')
  const body = ((await readBody()) ?? {}) as { name?: unknown; user?: unknown }
  if (at) {
    if (typeof body.user !== 'string' || !USER_ID.test(body.user)) return bad(400, 'Invalid user')
    const actor: Actor = { kind: 'human', id: body.user, name: body.user.slice(0, 4) }
    await rooms.restore(id, Number(at), actor)
  } else {
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : ''
    if (!name) return bad(400, 'Invalid name')
    await rooms.name(id, name)
  }
  return json(await rooms.versions(id))
}

export const USER_ID = /^[\w-]{8,64}$/
