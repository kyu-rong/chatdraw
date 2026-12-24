import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Session, docSchema, emptyDoc } from '@any-draw/core'

export const ROOM_ID = /^[a-z0-9][a-z0-9-]{0,62}$/

/** 그림 하나가 파일 하나다. 프로젝트 폴더에 두고 Git으로 관리할 수 있다. */
export class Rooms {
  private rooms = new Map<string, Promise<Session>>()
  private timers = new Map<string, NodeJS.Timeout>()
  private writes = new Map<string, Promise<void>>()
  private dir: string

  constructor(dir: string) {
    this.dir = dir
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

  private path = (id: string) => join(this.dir, `${id}.anydraw.json`)

  private async load(id: string) {
    let doc = emptyDoc({ title: id })
    try {
      doc = docSchema.parse(JSON.parse(await readFile(this.path(id), 'utf8')))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error(`${this.path(id)} is not a valid diagram`, { cause: error })
    }
    const session = new Session(doc)
    session.subscribe(() => {
      clearTimeout(this.timers.get(id))
      this.timers.set(id, setTimeout(() => void this.save(id, session).catch((e) => console.error('Failed to save:', e)), 200))
    })
    return session
  }

  private save(id: string, session: Session) {
    this.timers.delete(id)
    const write = (this.writes.get(id) ?? Promise.resolve()).catch(() => {}).then(async () => {
      await mkdir(this.dir, { recursive: true })
      // 쓰는 도중 종료되어도 기존 파일이 깨지지 않도록 임시 파일을 거친다.
      const temp = `${this.path(id)}.tmp`
      await writeFile(temp, `${JSON.stringify(session.doc, null, 2)}\n`)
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
