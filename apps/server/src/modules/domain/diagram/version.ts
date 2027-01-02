import { isBlank, type VersionInfo } from '@chatdraw/core'
import { fail, ok, type Result } from '../../common/result.ts'
import type { Diagram } from './diagram.ts'
import type { DiagramRepository } from './diagram.repository.ts'

/** An earlier state of a diagram, without its contents. at is when it was last changed, or when someone gave it a name. */
export interface Version extends VersionInfo {
  revision: number
  size: number
}

/** The oldest ones without a name make room for new ones. Nobody loses one that they named, so naming stops instead. */
export const KEPT_UNNAMED = 50
export const KEPT_NAMED = 50
export const KEPT_BYTES = 10_000_000

export class Versions {
  private readonly diagrams: DiagramRepository
  constructor(diagrams: DiagramRepository) {
    this.diagrams = diagrams
  }

  /** Keeps the diagram as it is, unless it is empty or already kept. With a name it is always kept. */
  async keep(diagram: Diagram, why: VersionInfo['why'], named?: { name: string; now: Date }): Promise<Result<void, 'full'>> {
    if (isBlank(diagram.doc)) return ok(undefined)
    const all = await this.diagrams.versions(diagram.id)
    if (!named && all.some((v) => v.revision === diagram.revision)) return ok(undefined)
    const size = Buffer.byteLength(JSON.stringify(diagram.doc))
    const names = all.filter((v) => v.why === 'named')
    let bytes = names.reduce((sum, v) => sum + v.size, size)
    if (named && (names.length >= KEPT_NAMED || bytes > KEPT_BYTES)) return fail('full')

    let at = (named?.now ?? diagram.changedAt).getTime()
    while (all.some((v) => v.at === at)) at++
    await this.diagrams.addVersion(diagram.id, { at, why, ...(named && { name: named.name }), revision: diagram.revision, size }, diagram.doc)

    let count = named ? 0 : 1
    const old = all.filter((v) => v.why !== 'named' && (++count > KEPT_UNNAMED || (bytes += v.size) > KEPT_BYTES))
    if (old.length)
      await this.diagrams.deleteVersions(
        diagram.id,
        old.map((v) => v.at),
      )
    return ok(undefined)
  }
}
