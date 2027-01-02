import { parentPort } from 'node:worker_threads'
import { CommandError, Session, buildScene, inked, toSvg, type Actor, type Command, type Doc } from '@chatdraw/core'
import { IconLibrary, libraryWith } from '@chatdraw/icons'
import { agentTools, stepOf } from '@chatdraw/tools'

export type Job =
  | { kind: 'edit'; doc: Doc; icons: string[]; tool: string; input: unknown }
  | { kind: 'submit'; doc: Doc; commands: Command[]; actor: Actor }
  | { kind: 'picture'; doc: Doc; svgs: Record<string, string> }
/** wrong is what the AI can correct. Classes do not survive the way between threads. */
export type Outcome = { value: unknown } | { wrong: string } | { broken: string }

const AI: Actor = { kind: 'agent', id: 'mcp', name: 'AI' }
const builtIn = new IconLibrary('')

const changed = (input: unknown) => (input as { changes?: Command[] }).changes ?? []

async function run(job: Job) {
  if (job.kind === 'picture')
    return toSvg(buildScene(job.doc), (icon, ink) => {
      const found = job.svgs[icon] ?? builtIn.svg(icon)
      return found && `data:image/svg+xml,${encodeURIComponent(ink ? inked(found, ink) : found)}`
    })
  const session = new Session(job.doc)
  if (job.kind === 'submit') {
    session.submit(job.actor, job.commands)
    return { doc: session.doc === job.doc ? undefined : session.doc }
  }
  const icons = job.icons.length ? libraryWith(job.icons) : builtIn
  const rooms = { open: async () => session, findIcon: async (_: string, name: string) => icons.pick(name), library: icons }
  const told = await agentTools.find((t) => t.name === job.tool)!.run(job.input as never, { rooms, actor: AI, urlOf: () => '' })
  return { doc: session.doc === job.doc ? undefined : session.doc, answer: { told, steps: changed(job.input).map((c) => stepOf(c, job.doc, session.doc)) } }
}

parentPort!.on('message', async (job: Job) => {
  let outcome: Outcome
  try {
    outcome = { value: await run(job) }
  } catch (error) {
    outcome = error instanceof CommandError ? { wrong: error.message } : { broken: String((error as Error).stack) }
  }
  parentPort!.postMessage(outcome)
})
