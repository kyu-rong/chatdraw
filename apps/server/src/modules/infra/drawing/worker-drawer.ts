import { Worker } from 'node:worker_threads'
import { CommandError, type Actor, type Command, type Doc, type DrawStep } from '@chatdraw/core'
import { fail, ok, type Result } from '../../common/result.ts'
import { Drawer, type DrawFailure, type Spent } from '../../domain/diagram/gateway/drawer.ts'
import type { Job, Outcome } from './drawing.worker.ts'

interface Waiting {
  job: Job
  spent: Spent
  done: (result: Result<unknown, DrawFailure>) => void
  failed: (error: Error) => void
}

/** Beside the source while developing, and beside the bundle once built */
const file = new URL(`./drawing.worker.${import.meta.url.endsWith('.ts') ? 'ts' : 'js'}`, import.meta.url)

/** A few threads that draw one drawing at a time. One that takes too long is stopped, and the next drawing gets a new thread. */
export class WorkerDrawer extends Drawer {
  private readonly idle: Worker[] = []
  private readonly queue: Waiting[] = []
  private readonly all = new Set<Worker>()
  private readonly threads: number
  private readonly longest: number
  private readonly most: number
  constructor({ threads = 2, longest = 5000, most = 50 } = {}) {
    super()
    this.threads = threads
    this.longest = longest
    this.most = most
  }

  async edit(doc: Doc, icons: string[], tool: string, input: unknown, spent: Spent) {
    const drawn = (await this.run({ kind: 'edit', doc, icons, tool, input }, spent)) as Result<{ doc?: Doc; answer: { told: unknown; steps: DrawStep[] } }, DrawFailure>
    return drawn.ok ? ok({ doc: drawn.value.doc ?? doc, answer: drawn.value.answer }) : drawn
  }
  async submit(doc: Doc, commands: Command[], actor: Actor, spent: Spent) {
    const drawn = (await this.run({ kind: 'submit', doc, commands, actor }, spent)) as Result<{ doc?: Doc }, DrawFailure>
    return drawn.ok ? ok({ doc: drawn.value.doc ?? doc, answer: undefined }) : drawn
  }
  async picture(doc: Doc, svgs: Record<string, string>, spent?: Spent) {
    return (await this.run({ kind: 'picture', doc, svgs }, spent)) as Result<string, DrawFailure>
  }
  async close() {
    await Promise.all([...this.all].map((w) => w.terminate()))
  }

  private run(job: Job, spent: Spent = () => {}) {
    if (this.queue.length >= this.most) return Promise.resolve(fail('crowded'))
    return new Promise<Result<unknown, DrawFailure>>((done, failed) => {
      this.queue.push({ job, spent, done, failed })
      this.next()
    })
  }

  private next() {
    if (!this.queue.length) return
    const worker = this.idle.pop() ?? (this.all.size < this.threads ? this.start() : undefined)
    if (!worker) return
    const { job, spent, done, failed } = this.queue.shift()!
    const start = performance.now()
    worker.removeAllListeners()
    const finish = (settle: () => void, stop: boolean) => {
      clearTimeout(timer)
      spent(performance.now() - start)
      worker.removeAllListeners()
      // It can also stop while it has nothing to do, or report an error on its way out.
      worker.on('error', () => {})
      worker.on('exit', () => this.forget(worker))
      if (stop) {
        this.forget(worker)
        void worker.terminate()
      } else this.idle.push(worker)
      settle()
      this.next()
    }
    const timer = setTimeout(() => finish(() => done(fail('too_complex')), true), this.longest)
    worker.on('message', (outcome: Outcome) =>
      finish(() => ('value' in outcome ? done(ok(outcome.value)) : failed('wrong' in outcome ? new CommandError(outcome.wrong) : new Error(outcome.broken))), false),
    )
    worker.on('error', (error) => finish(() => failed(error as Error), true))
    worker.on('exit', () => finish(() => failed(new Error('A drawing thread stopped')), true))
    worker.postMessage(job)
  }

  private forget(worker: Worker) {
    this.all.delete(worker)
    const at = this.idle.indexOf(worker)
    if (at >= 0) this.idle.splice(at, 1)
  }

  private start() {
    const worker = new Worker(file, { resourceLimits: { maxOldGenerationSizeMb: 256 } })
    // A server that shuts down does not wait for it.
    worker.unref()
    this.all.add(worker)
    return worker
  }
}
