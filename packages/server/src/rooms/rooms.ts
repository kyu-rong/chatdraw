import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Session, docSchema, emptyDoc, iconsOf } from '@any-draw/core'
import type { IconLibrary } from '@any-draw/icons'
import { z } from 'zod'

export const ROOM_ID = /^[a-z0-9][a-z0-9-]{0,62}$/

const iconsSchema = z.object({ icons: z.record(z.string(), z.string()).default({}) })

/** 그림 하나가 파일 하나다. 프로젝트 폴더에 두고 Git으로 관리할 수 있다. */
export class Rooms {
  private rooms = new Map<string, Promise<Session>>()
  private timers = new Map<string, NodeJS.Timeout>()
  private writes = new Map<string, Promise<void>>()
  /** 그림마다 거기에 쓴 아이콘의 원본. 바뀌지 않는 자료라서 편집 기록과 동기화에는 넣지 않는다. */
  private icons = new Map<string, Map<string, string>>()
  private dir: string
  library: IconLibrary

  constructor(dir: string, library: IconLibrary) {
    this.dir = dir
    this.library = library
  }

  open(id: string): Promise<Session> {
    if (!ROOM_ID.test(id)) return Promise.reject(new Error('Diagram id must be lowercase letters, digits and hyphens'))
    let room = this.rooms.get(id)
    if (!room) {
      room = this.load(id)
      this.rooms.set(id, room)
      // 깨진 파일을 고친 뒤 다시 열 수 있도록 실패는 기억하지 않는다.
      room.catch(() => this.rooms.delete(id))
    }
    return room
  }

  /** 그림이 가진 원본을 먼저 쓰고, 아직 쓰지 않은 아이콘은 보관함에서 찾는다. */
  async icon(id: string, icon: string): Promise<string | undefined> {
    await this.open(id)
    return this.icons.get(id)!.get(icon) ?? this.library.svg(icon)
  }

  private path = (id: string) => join(this.dir, `${id}.anydraw.json`)

  private async load(id: string) {
    let doc = emptyDoc({ title: id })
    let icons = new Map<string, string>()
    try {
      const file = JSON.parse(await readFile(this.path(id), 'utf8'))
      doc = docSchema.parse(file)
      icons = new Map(Object.entries(iconsSchema.parse(file).icons))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error(`${this.path(id)} is not a valid diagram`, { cause: error })
    }
    const session = new Session(doc)
    const keep = () => {
      for (const icon of iconsOf(session.doc)) {
        const svg = icons.has(icon) ? undefined : this.library.svg(icon)
        if (svg) icons.set(icon, svg)
      }
    }
    keep()
    this.icons.set(id, icons)
    session.subscribe(() => {
      keep()
      clearTimeout(this.timers.get(id))
      this.timers.set(
        id,
        setTimeout(() => void this.save(id, session).catch((e) => console.error('Failed to save:', e)), 200),
      )
    })
    return session
  }

  private save(id: string, session: Session) {
    this.timers.delete(id)
    const write = (this.writes.get(id) ?? Promise.resolve())
      .catch(() => {})
      .then(async () => {
        await mkdir(this.dir, { recursive: true })
        // 쓰는 도중 종료되어도 기존 파일이 깨지지 않도록 임시 파일을 거친다.
        const temp = `${this.path(id)}.tmp`
        const used = iconsOf(session.doc)
        const icons = Object.fromEntries([...this.icons.get(id)!].filter(([icon]) => used.has(icon)))
        await writeFile(temp, `${JSON.stringify({ ...session.doc, icons }, null, 2)}\n`)
        await rename(temp, this.path(id))
      })
    this.writes.set(id, write)
    return write
  }

  async flush() {
    for (const [id, timer] of [...this.timers]) {
      clearTimeout(timer)
      void this.save(id, await this.rooms.get(id)!)
    }
    await Promise.all(this.writes.values())
  }
}
