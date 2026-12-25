import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { Session, buildScene, docSchema, emptyDoc, iconsOf, inked, toSvg, type Actor, type DiagramInfo, type Doc, type VersionInfo } from '@any-draw/core'
import type { IconLibrary } from '@any-draw/icons'
import { z } from 'zod'

export const ROOM_ID = /^[a-z0-9][a-z0-9-]{0,62}$/

/** 새 그림에 붙이는 id. 사람이 정한 이름이 아니므로 제목으로 쓰지 않는다. */
export const newId = () => `d-${randomUUID().slice(0, 8)}`
const NEW_ID = /^d-[0-9a-f]{8}$/

const ENDING = '.anydraw.json'
/** 이만큼 손을 떼면 작업을 멈춘 것으로 보고 그때의 그림을 보관한다. */
const PAUSE_MS = 3 * 60_000
/** AI의 변경 사이가 이보다 길면 다른 요청으로 본다. */
const REQUEST_GAP_MS = 30_000
/** 이름 없는 기록은 최근 것만 남긴다. 이름 붙인 기록은 지우지 않는다. */
const KEPT = 100

const versionSchema = z.object({ version: z.object({ why: z.enum(['pause', 'ai', 'restore', 'named']), name: z.string().optional() }) })
const iconsSchema = z.object({ icons: z.record(z.string(), z.string()).default({}) })

/** 그림 하나가 파일 하나다. 프로젝트 폴더에 두고 Git으로 관리할 수 있다. */
export class Rooms {
  private rooms = new Map<string, Promise<Session>>()
  private timers = new Map<string, NodeJS.Timeout>()
  private writes = new Map<string, Promise<void>>()
  /** 그림마다 거기에 쓴 아이콘의 원본. 바뀌지 않는 자료라서 편집 기록과 동기화에는 넣지 않는다. */
  private icons = new Map<string, Map<string, string>>()
  /** 그림마다 마지막으로 보관한 모습 */
  private kept = new Map<string, Promise<Doc | undefined>>()
  /** 아직 보관하지 않은 작업이 있는 그림 */
  private working = new Map<string, NodeJS.Timeout>()
  private infos = new Map<string, DiagramInfo>()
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

  /** AI가 적은 이름이나 id에 맞는 아이콘의 id */
  async findIcon(id: string, name: string): Promise<string | undefined> {
    return (await this.icon(id, name)) ? name : this.library.pick(name)
  }

  private path = (id: string) => join(this.dir, id + ENDING)

  private async load(id: string) {
    let doc = emptyDoc(NEW_ID.test(id) ? {} : { title: id })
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
    let [before, last, byAgent] = [session.doc, 0, false]
    session.subscribe(({ actor }) => {
      keep()
      const agent = actor.kind === 'agent'
      const asked = agent && (!byAgent || Date.now() - last > REQUEST_GAP_MS)
      // 다시 손대기 시작할 때와 AI가 고치기 직전의 그림을 남긴다.
      if (asked || !this.working.has(id)) void this.keep(id, before, asked ? 'ai' : 'pause')
      ;[before, last, byAgent] = [session.doc, Date.now(), agent]
      clearTimeout(this.working.get(id))
      this.working.set(id, setTimeout(() => this.rest(id, session), PAUSE_MS).unref())
      // 변경이 이어져도 미루지 않는다. 미루면 AI가 그리는 도중 갑자기 꺼졌을 때 그린 것을 모두 잃는다.
      if (this.timers.has(id)) return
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

  // ─ 작업 기록 ─────────────────────────────

  private past = (id: string) => join(this.dir, '.history', id)

  private rest(id: string, session: Session) {
    clearTimeout(this.working.get(id))
    this.working.delete(id)
    void this.keep(id, session.doc, 'pause')
  }

  /** 그때의 그림을 파일로 남긴다. 비어 있거나 마지막 기록과 같으면 남기지 않는다. */
  private keep(id: string, doc: Doc, why: VersionInfo['why'], name?: string) {
    const last = this.kept.get(id) ?? this.latest(id)
    const icons = Object.fromEntries([...this.icons.get(id)!])
    const kept = last.then(async (old) => {
      if (!Object.keys(doc.nodes).length || (!name && isDeepStrictEqual(old, doc))) return old
      try {
        await mkdir(this.past(id), { recursive: true })
        const times = await this.times(id)
        const at = Math.max(Date.now(), (times[0] ?? 0) + 1)
        await writeFile(join(this.past(id), `${at}.json`), JSON.stringify({ ...doc, icons, version: { why, name } }))
        if (times.length >= KEPT) {
          const unnamed = (await this.versions(id)).filter((v) => !v.name)
          for (const v of unnamed.slice(KEPT)) await rm(join(this.past(id), `${v.at}.json`))
        }
        return doc
      } catch (error) {
        console.error('Failed to keep a version:', error)
        return old
      }
    })
    this.kept.set(id, kept)
    return kept
  }

  /** 새것부터 늘어놓은 기록의 시각 */
  private async times(id: string) {
    const files = await readdir(this.past(id)).catch(() => [])
    return files.flatMap((f) => (/^\d+\.json$/.test(f) ? [parseInt(f)] : [])).sort((a, b) => b - a)
  }
  private async latest(id: string) {
    const [at] = await this.times(id)
    return at
      ? this.read(join(this.past(id), `${at}.json`)).then(
          ({ doc }) => doc,
          () => undefined,
        )
      : undefined
  }
  private async read(path: string) {
    const file: unknown = JSON.parse(await readFile(path, 'utf8'))
    return { file, doc: docSchema.parse(file), icons: iconsSchema.parse(file).icons }
  }

  async versions(id: string): Promise<VersionInfo[]> {
    const found = await Promise.all(
      (await this.times(id)).map(async (at) => {
        const version = versionSchema.safeParse(await readFile(join(this.past(id), `${at}.json`), 'utf8').then(JSON.parse, () => undefined))
        return version.success ? [{ at, ...version.data.version }] : []
      }),
    )
    return found.flat()
  }
  /** 지금 그림에 이름을 붙여 남긴다. */
  async name(id: string, name: string) {
    await this.keep(id, (await this.open(id)).doc, 'named', name)
  }
  async restore(id: string, at: number, actor: Actor) {
    const session = await this.open(id)
    const { doc, icons } = await this.read(join(this.past(id), `${at}.json`))
    await this.keep(id, session.doc, 'restore')
    for (const [icon, svg] of Object.entries(icons)) this.icons.get(id)!.set(icon, svg)
    session.restore(actor, doc)
  }

  // ─ 목록 ─────────────────────────────

  /** 최근에 고친 것부터 늘어놓은 모든 그림 */
  async list(): Promise<DiagramInfo[]> {
    await this.saveAll()
    const files = (await readdir(this.dir).catch(() => [])).filter((f) => f.endsWith(ENDING) && ROOM_ID.test(f.slice(0, -ENDING.length)))
    const infos = await Promise.all(
      files.map(async (f) => {
        const id = f.slice(0, -ENDING.length)
        const updated = (await stat(join(this.dir, f))).mtimeMs
        const known = this.infos.get(id)
        if (known?.updated === updated) return known
        // 깨진 파일도 보여 준다. 열면 무엇이 잘못됐는지 알려 준다.
        const info = await this.read(join(this.dir, f)).then(
          ({ doc }) => ({
            id,
            updated,
            title: doc.meta.title,
            words: [...Object.values(doc.nodes), ...Object.values(doc.groups)].flatMap((n) => [n.label, n.note ?? '', ...('columns' in n ? (n.columns ?? []) : [])]).filter(Boolean),
          }),
          () => ({ id, updated, title: id, words: [] }),
        )
        this.infos.set(id, info)
        return info
      }),
    )
    return infos.sort((a, b) => b.updated - a.updated)
  }
  /** 저장된 그림이나 기록 하나를 이미지로 그린다. */
  async picture(id: string, at?: number) {
    const { doc, icons } = await this.read(at ? join(this.past(id), `${at}.json`) : this.path(id))
    return toSvg(buildScene(doc), (icon, ink) => {
      const svg = icons[icon] ?? this.library.svg(icon)
      return svg && `data:image/svg+xml,${encodeURIComponent(ink ? inked(svg, ink) : svg)}`
    })
  }

  async flush() {
    for (const id of [...this.working.keys()]) this.rest(id, await this.rooms.get(id)!)
    await Promise.all([this.saveAll(), ...this.kept.values()])
  }
  private async saveAll() {
    for (const [id, timer] of [...this.timers]) {
      clearTimeout(timer)
      void this.save(id, await this.rooms.get(id)!)
    }
    await Promise.all(this.writes.values())
  }
}
