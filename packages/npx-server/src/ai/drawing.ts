import { setTimeout as sleep } from 'node:timers/promises'
import { CommandError, commandSchema, execute, type Actor, type Command, type Doc, type DrawStep, type Draft } from '@chatdraw/core'
import type { Outline } from '@chatdraw/tools'

/** The interval between changes, so that the eye can follow even when they arrive at once. */
const STEP_MS = 120
/** The most time spent on spreading out changes that arrived at once. The AI waits that much longer. */
const CATCH_UP_MS = 1500

/** One line to show. The name of something removed is looked up in the diagram before the removal. */
function stepOf(change: Command, before: Doc, after: Doc): DrawStep {
  const id = 'id' in change && change.id ? change.id : change.type === 'connect' ? `${change.from}-${change.to}` : ''
  const doc = after.nodes[id] || after.edges[id] || after.groups[id] ? after : before
  const edge = doc.edges[id]
  const nameOf = (id: string) => (doc.nodes[id] ?? doc.groups[id])?.label
  const text = edge ? `${nameOf(edge.from)} → ${nameOf(edge.to)}` : nameOf(id)
  return { type: change.type, id, text: text ?? after.meta.title }
}

/**
 * Shows changes in the order they arrive while the AI is still writing them. The tool makes the final decision on whether they are valid.
 * With an outline each box is drawn in its final place right away. Without one only the steps are told, and the drawing appears once it is complete.
 */
export class Drawing {
  stopped = false
  private broken = false
  private trial: Doc
  private arrived: unknown[] = []
  private shown: Command[] = []
  private pumping?: Promise<void>
  private draft: Draft
  private actor: Actor
  private outline: Outline | undefined
  /** Everything so far was in the outline. */
  private planned: boolean
  private on: { step(step: DrawStep): void; undone(): void; ready(change: Command): Promise<Command> }

  constructor(actor: Actor, draft: Draft, outline: Outline | undefined, on: Drawing['on']) {
    this.actor = actor
    this.draft = draft
    this.outline = outline
    this.planned = Boolean(outline)
    this.trial = draft.base
    this.on = on
  }

  private get behind() {
    return !this.stopped && !this.broken && this.shown.length < this.arrived.length
  }

  /** Everything up to here has fully arrived. */
  feed(changes: unknown[]) {
    this.arrived = changes
    return (this.pumping ??= this.pump().finally(() => (this.pumping = undefined)))
  }

  /** Waits until everything that arrived has been shown. */
  async wait(changes: unknown[]) {
    do await this.feed(changes)
    while (this.behind)
  }

  finish(commands: Command[]) {
    return this.drawn(this.draft.finish(commands, this.outline?.fits(commands) ? this.outline.chosen : undefined))
  }

  /** Keeps what has been shown so far, and arranges it. */
  stop() {
    if (!this.stopped && this.shown.length) this.draft.finish(this.shown, this.outline?.chosen)
    this.stopped = true
  }

  private drawn(done: boolean) {
    if (!done) this.on.undone()
    return done
  }

  discard() {
    this.stopped = true
    this.draft.discard()
  }

  private async pump() {
    while (this.behind) {
      const written = commandSchema.safeParse(this.arrived[this.shown.length]).data as Command | undefined
      const change = written && (await this.on.ready(written).catch(() => undefined))
      // On an invalid change, only the preview stops. The tool tells the AI why.
      if (!change) return void (this.broken = true)
      if (this.stopped) return
      const before = this.trial
      try {
        this.trial = execute(before, [change], this.actor)
      } catch (error) {
        if (!(error instanceof CommandError)) console.error(error)
        return void (this.broken = true)
      }
      this.shown.push(change)
      this.on.step(stepOf(change, before, this.trial))
      const placed = this.planned && this.outline?.place(this.trial)
      if (!placed) this.planned = false
      else if (!this.drawn(this.draft.show(placed))) return
      await sleep(Math.min(STEP_MS, CATCH_UP_MS / this.arrived.length))
    }
  }
}
