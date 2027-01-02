import type { Doc } from '@chatdraw/core'
import type { Result } from '../../common/result.ts'

/** too_complex took longer than a drawing may, and crowded means that too many are waiting already. */
export type DrawFailure = 'too_complex' | 'crowded'

/** Told how many milliseconds the drawing took, without the time it waited for its turn */
export type Spent = (milliseconds: number) => void

/** Does the slow work on a drawing, apart from everything else. A drawing full of arrows would otherwise stop the server for everyone. */
export abstract class Drawer {
  /** Runs a tool of the AI. It returns the same doc if nothing changed, and throws a CommandError if the AI has to correct something. */
  abstract edit(doc: Doc, tool: string, input: unknown, spent: Spent): Promise<Result<{ doc: Doc; answer: unknown }, DrawFailure>>
  /** The drawing as an SVG */
  abstract picture(doc: Doc): Promise<Result<string, DrawFailure>>
  abstract close(): Promise<void>
}
