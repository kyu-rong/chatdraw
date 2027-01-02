import type { Actor, Command, Doc, DrawStep } from '@chatdraw/core'
import type { Result } from '../../../common/result.ts'

/** too_complex took longer than a drawing may, and crowded means that too many are waiting already. */
export type DrawFailure = 'too_complex' | 'crowded'

/** Told how many milliseconds the drawing took, without the time it waited for its turn */
export type Spent = (milliseconds: number) => void

/** Does the slow work on a drawing, apart from everything else. A drawing full of arrows would otherwise stop the server for everyone. */
export abstract class Drawer {
  /** Runs a tool of the AI. icons are the ids of what people uploaded to this diagram. told is what the AI reads, and steps is what it changed. It returns the same doc if nothing changed, and throws a CommandError if the AI has to correct something. */
  abstract edit(doc: Doc, icons: string[], tool: string, input: unknown, spent: Spent): Promise<Result<{ doc: Doc; answer: { told: unknown; steps: DrawStep[] } }, DrawFailure>>
  /** Runs what a person did by hand. Throws a CommandError if it does not fit the diagram anymore. */
  abstract submit(doc: Doc, commands: Command[], actor: Actor, spent: Spent): Promise<Result<{ doc: Doc; answer: undefined }, DrawFailure>>
  /** The drawing as an SVG. svgs are the uploaded icons in it. */
  abstract picture(doc: Doc, svgs: Record<string, string>, spent?: Spent): Promise<Result<string, DrawFailure>>
  abstract close(): Promise<void>
}
