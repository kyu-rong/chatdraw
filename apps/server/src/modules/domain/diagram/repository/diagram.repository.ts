import type { Doc } from '@chatdraw/core'
import type { Diagram } from '../model/diagram.ts'
import type { OwnIcon } from '../model/icon.ts'
import type { Said } from '../model/said.ts'
import type { Access } from '../model/share-key.ts'
import type { Version } from '../model/version.ts'

/** What the domain needs from storage. infra implements it. */
export abstract class DiagramRepository {
  /** Stores a new diagram together with the hashes of its two links. */
  abstract create(diagram: Diagram, hashes: Record<Access, string>): Promise<void>
  abstract findByHash(hash: string): Promise<{ diagram: Diagram; access: Access } | undefined>
  /** Returns false if someone else saved the revision before this one first. */
  abstract save(diagram: Diagram): Promise<boolean>
  /** Gives a link another hash. Returns false if it is not there, also when someone else replaced it first. */
  abstract replaceHash(from: string, to: string): Promise<boolean>
  /** Nothing changes if it is already there. */
  abstract addViewLink(id: string, hash: string): Promise<void>
  /** What was asked for a diagram, the oldest first */
  abstract said(id: string): Promise<Said[]>
  /** Replaces all of it. Nothing happens if the diagram is gone. */
  abstract keepSaid(id: string, said: Said[]): Promise<void>
  /** Earlier states of a diagram, the newest first */
  abstract versions(id: string): Promise<Version[]>
  abstract version(id: string, at: number): Promise<Doc | undefined>
  abstract addVersion(id: string, version: Version, doc: Doc): Promise<void>
  abstract deleteVersions(id: string, ats: number[]): Promise<void>
  /** The icons that were uploaded to a diagram, the newest first */
  abstract icons(id: string): Promise<OwnIcon[]>
  /** What the icons with these ids look like. The ones that are not there are left out. */
  abstract svgs(id: string, icons: string[]): Promise<Record<string, string>>
  /** Nothing changes if it is already there. */
  abstract addIcon(id: string, icon: OwnIcon, svg: string): Promise<void>
  /** Returns how many it deleted, together with everything that belongs to them. */
  abstract deleteExpired(now: Date): Promise<number>
}
