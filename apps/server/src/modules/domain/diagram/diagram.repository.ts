import type { Diagram } from './diagram.ts'
import type { Said } from './said.ts'
import type { Access } from './share-key.ts'

/** What the domain needs from storage. infra implements it. */
export abstract class DiagramRepository {
  /** Stores a new diagram together with the hashes of its two links. */
  abstract create(diagram: Diagram, hashes: Record<Access, string>): Promise<void>
  abstract findByHash(hash: string): Promise<{ diagram: Diagram; access: Access } | undefined>
  /** Returns false if someone else saved the revision before this one first. */
  abstract save(diagram: Diagram): Promise<boolean>
  /** Gives a link another hash. Returns false if it is not there, also when someone else replaced it first. */
  abstract replaceHash(from: string, to: string): Promise<boolean>
  /** What was asked for a diagram, the oldest first */
  abstract said(id: string): Promise<Said[]>
  /** Replaces all of it. Nothing happens if the diagram is gone. */
  abstract keepSaid(id: string, said: Said[]): Promise<void>
  /** Returns how many it deleted. */
  abstract deleteExpired(now: Date): Promise<number>
}
