import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import {
  FORMAT,
  Session,
  buildScene,
  canRead,
  docSchema,
  emptyDoc,
  formatOf,
  iconsOf,
  inked,
  isBlank,
  laterFormat,
  repair,
  toSvg,
  type Actor,
  type DiagramInfo,
  type Doc,
  type VersionInfo,
} from '@chatdraw/core'
import type { IconLibrary } from '@chatdraw/icons'
import { z } from 'zod'

export const ROOM_ID = /^[a-z0-9][a-z0-9-]{0,62}$/

/** The id of a new diagram. No person chose it, so it is not used as a title. */
export const newId = () => `d-${randomUUID().slice(0, 8)}`
const NEW_ID = /^d-[0-9a-f]{8}$/

const ENDING = '.chatdraw.json'
/** Diagrams saved before the project was renamed. They stay where they are. */
const OLD_ENDING = '.anydraw.json'
/** After this long without changes, the work counts as paused and the diagram is kept as a version. */
const PAUSE_MS = 3 * 60_000
/** A longer pause than this between changes by the AI means a different request. */
const REQUEST_GAP_MS = 30_000
/** Only recent unnamed versions are kept. Named versions are never removed. */
const KEPT = 100

const versionSchema = z.object({ version: z.object({ why: z.enum(['pause', 'ai', 'restore', 'named']), name: z.string().optional() }) })
const formatSchema = z.object({
  format: z
    .string()
    .regex(/^\d+\.\d+\.\d+$/)
    .default('1.0.0'),
})
const iconsSchema = z.object({ icons: z.record(z.string(), z.string()).default({}) })

/** A file made by a newer chatdraw, in a format that this one cannot read right. */
export class NewerFile extends Error {
  constructor(path: string) {
    super(`${path} was made with a newer chatdraw. Update with: npx chatdraw@latest`)
  }
}

function parsed(path: string, text: string) {
  const file = JSON.parse(text) as Record<string, unknown>
  const { format } = formatSchema.parse(file)
  if (!canRead(format)) throw new NewerFile(path)
  const { meta, nodes, edges, groups, zones } = docSchema.parse(file)
  const { icons } = iconsSchema.parse(file)
  const known = new Set(['format', 'version', 'icons', 'meta', 'nodes', 'edges', 'groups', 'zones'])
  const more = Object.fromEntries(Object.entries(file).filter(([key]) => !known.has(key)))
  // An older chatdraw may have removed a box without knowing what goes around it.
  return { doc: repair({ meta, nodes, edges, groups, zones } as Doc), icons, rest: { format, more } }
}

/** One file per diagram. It can live in a project folder and be managed with Git. */
export class Rooms {
  private rooms = new Map<string, Promise<Session>>()
  private timers = new Map<string, NodeJS.Timeout>()
  private writes = new Map<string, Promise<void>>()
  /** The original icons used in each diagram. They never change, so they stay out of the edit history and sync. */
  private icons = new Map<string, Map<string, string>>()
  /** The format of each file, and what this chatdraw does not know in it */
  private rests = new Map<string, { format: string; more: Record<string, unknown> }>()
  /** The last version kept of each diagram */
  private kept = new Map<string, Promise<Doc | undefined>>()
  /** Diagrams with work that has not been kept as a version yet */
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
      // Failures are not remembered, so that a broken file can be fixed and opened again.
      room.catch(() => this.rooms.delete(id))
    }
    return room
  }

  /** Uses the original kept in the diagram first, and looks in the library for icons not used yet. */
  async icon(id: string, icon: string): Promise<string | undefined> {
    await this.open(id)
    return this.icons.get(id)!.get(icon) ?? this.library.svg(icon)
  }

  /** The id of the icon that matches a name or id from the AI */
  async findIcon(id: string, name: string): Promise<string | undefined> {
    return (await this.icon(id, name)) ? name : this.library.pick(name)
  }

  private path(id: string) {
    const old = join(this.dir, id + OLD_ENDING)
    return existsSync(old) ? old : join(this.dir, id + ENDING)
  }

  private async load(id: string) {
    let doc = emptyDoc(NEW_ID.test(id) ? {} : { title: id })
    let icons = new Map<string, string>()
    try {
      const file = await this.read(this.path(id))
      doc = file.doc
      icons = new Map(Object.entries(file.icons))
      this.rests.set(id, file.rest)
    } catch (error) {
      if (error instanceof NewerFile) throw error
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
      // Keeps the diagram as it was when work resumes and right before the AI edits it.
      if (asked || !this.working.has(id)) void this.keep(id, before, asked ? 'ai' : 'pause')
      ;[before, last, byAgent] = [session.doc, Date.now(), agent]
      clearTimeout(this.working.get(id))
      this.working.set(id, setTimeout(() => this.rest(id, session), PAUSE_MS).unref())
      // Saving is not postponed while changes keep coming. Otherwise a sudden shutdown while the AI draws would lose everything drawn.
      if (this.timers.has(id)) return
      this.timers.set(
        id,
        setTimeout(() => void this.save(id, session).catch((e) => console.error('Failed to save:', e)), 200),
      )
    })
    return session
  }

  /** What goes into a file. A file from a later format keeps that format, together with what only it knows. */
  private fileOf(id: string, doc: Doc, icons: Record<string, string>) {
    const { format, more } = this.rests.get(id) ?? { format: FORMAT, more: {} }
    const later = laterFormat(FORMAT, format) !== FORMAT
    return { format: later ? format : formatOf(doc), ...doc, ...more, icons }
  }

  private save(id: string, session: Session) {
    this.timers.delete(id)
    const write = (this.writes.get(id) ?? Promise.resolve())
      .catch(() => {})
      .then(async () => {
        await mkdir(this.dir, { recursive: true })
        // Goes through a temporary file, so that stopping midway does not break the existing file.
        const temp = `${this.path(id)}.tmp`
        const used = iconsOf(session.doc)
        const icons = Object.fromEntries([...this.icons.get(id)!].filter(([icon]) => used.has(icon)))
        await writeFile(temp, `${JSON.stringify(this.fileOf(id, session.doc, icons), null, 2)}\n`)
        await rename(temp, this.path(id))
      })
    this.writes.set(id, write)
    return write
  }

  // ─ Versions ─────────────────────────────

  private past = (id: string) => join(this.dir, '.history', id)

  private rest(id: string, session: Session) {
    clearTimeout(this.working.get(id))
    this.working.delete(id)
    void this.keep(id, session.doc, 'pause')
  }

  /** Keeps the current diagram as a file, unless it is empty or the same as the last version. */
  private keep(id: string, doc: Doc, why: VersionInfo['why'], name?: string) {
    const last = this.kept.get(id) ?? this.latest(id)
    const icons = Object.fromEntries([...this.icons.get(id)!])
    const kept = last.then(async (old) => {
      if (isBlank(doc) || (!name && isDeepStrictEqual(old, doc))) return old
      try {
        await mkdir(this.past(id), { recursive: true })
        const times = await this.times(id)
        const at = Math.max(Date.now(), (times[0] ?? 0) + 1)
        await writeFile(join(this.past(id), `${at}.json`), JSON.stringify({ ...this.fileOf(id, doc, icons), version: { why, name } }))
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

  /** Times of the versions, newest first */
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
    return parsed(path, await readFile(path, 'utf8'))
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
  /** Keeps the current diagram under a name. */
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

  // ─ List ─────────────────────────────

  /** All diagrams, most recently changed first */
  async list(): Promise<DiagramInfo[]> {
    await this.saveAll()
    const files = await readdir(this.dir).catch(() => [])
    const ids = new Set([ENDING, OLD_ENDING].flatMap((e) => files.filter((f) => f.endsWith(e)).map((f) => f.slice(0, -e.length))))
    const infos = await Promise.all(
      [...ids]
        .filter((id) => ROOM_ID.test(id))
        .map(async (id) => {
          const updated = (await stat(this.path(id))).mtimeMs
          const known = this.infos.get(id)
          if (known?.updated === updated) return known
          // Broken files are listed too. Opening one explains what is wrong.
          const info = await this.read(this.path(id)).then(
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
  /** Draws a stored diagram or one of its versions as an image. */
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
