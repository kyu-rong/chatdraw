import { applyPatches, diff, repair, revert, type Actor, type Doc, type Patch } from '../model/model.ts'
import type { Chosen } from '../layout/index.ts'
import { execute, type Command } from './commands.ts'

export interface Change {
  seq: number
  actor: Actor
  patches: Patch[]
  /** Lets a client that drew optimistically recognize its own change */
  txId?: string
}

/** A batch of changes from the AI that is not finished yet */
export interface Draft {
  /** The diagram before this batch */
  base: Doc
  /** Shows how far the drawing has come. If the user canceled midway, it does nothing and returns false. */
  show(doc: Doc): boolean
  /** Draws all the changes and arranges them once, along chosen if it was planned. If the user canceled midway, it does nothing and returns false. */
  finish(commands: Command[], chosen?: Chosen): boolean
  /** Reverts everything this batch has drawn. */
  discard(): void
}

interface Entry {
  actor: Actor
  request?: string
  before: Doc
  after: Doc
}

/**
 * The single source of truth for one diagram. The order of changes is decided only here.
 * It knows nothing about the network or files, so the server, tests and standalone apps can all use it as is.
 */
export class Session {
  doc: Doc
  seq = 0
  private done: Entry[] = []
  private undone: Entry[] = []
  private listeners = new Set<(change: Change) => void>()

  private kept: number

  constructor(doc: Doc, kept = 200) {
    this.doc = doc
    this.kept = kept
  }

  subscribe(listener: (change: Change) => void) {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  submit(actor: Actor, commands: Command[], options: { request?: string; txId?: string } = {}) {
    const before = this.doc
    const after = execute(before, commands, actor)
    this.record(actor, before, after, options.request)
    this.commit(actor, after, options.txId)
  }

  /**
   * Shows as much as has arrived while the AI is still writing its changes.
   * In the end all of it runs again from the original document, so nothing depends on how it was shown until then.
   */
  draft(actor: Actor, request: string): Draft {
    const base = this.doc
    let drawn = base
    let entry: Entry | undefined
    const canceled = () => entry && !this.done.includes(entry)
    const show = (after: Doc) => {
      if (entry) entry.after = after
      else entry = this.record(actor, base, after, request)
      // Edits made by people during the drawing are put back on top of the new result.
      const next = repair(applyPatches(after, diff(drawn, this.doc)))
      drawn = after
      this.commit(actor, next)
    }
    return {
      base,
      show: (doc) => {
        if (canceled()) return false
        show(doc)
        return true
      },
      finish: (commands, chosen) => {
        if (canceled()) return false
        show(execute(base, commands, actor, chosen))
        return true
      },
      discard: () => {
        if (!entry || !this.done.includes(entry)) return
        // If it was merged with an earlier change of the same request, keep the earlier change.
        if (entry.before === base) this.done.splice(this.done.indexOf(entry), 1)
        else entry.after = base
        this.commit(actor, revert(this.doc, base, drawn))
      },
    }
  }

  /** Replaces the whole diagram, with a stored one or with what came out of a change made elsewhere. Like any other change, it can be undone in one step. */
  restore(actor: Actor, doc: Doc, options: { request?: string; txId?: string } = {}) {
    // What stayed the same is shared with the diagram before, so that the history takes little memory.
    const after = applyPatches(this.doc, diff(this.doc, doc))
    this.record(actor, this.doc, after, options.request)
    this.commit(actor, after, options.txId)
  }

  private record(actor: Actor, before: Doc, after: Doc, request?: string): Entry {
    const last = this.done.at(-1)
    // Merged so that a request the AI handled in several steps is still undone in one.
    const continues = request !== undefined && last?.request === request && last.actor.id === actor.id && last.after === before
    const entry = continues ? last : { actor, request, before, after }
    entry.after = after
    if (!continues) this.done.push(entry)
    // ponytail: keeps only the latest entries. Switch to a patch log if a longer history is needed.
    if (this.done.length > this.kept) this.done.shift()
    this.undone = this.undone.filter((e) => !owns(actor, e))
    return entry
  }

  /** Undoes only changes made by the user, by the AI they called, or by an MCP agent whose requester is unknown. The work of others is never undone. */
  undo = (actor: Actor) => this.step(actor, this.done, this.undone)
  redo = (actor: Actor) => this.step(actor, this.undone, this.done)

  private step(actor: Actor, from: Entry[], to: Entry[]) {
    const index = from.findLastIndex((e) => owns(actor, e))
    if (index < 0) return false
    const [entry] = from.splice(index, 1)
    const before = this.doc
    const after = revert(before, entry!.before, entry!.after)
    to.push({ actor: entry!.actor, before, after })
    this.commit(actor, after)
    return true
  }

  private commit(actor: Actor, after: Doc, txId?: string) {
    const patches = diff(this.doc, after)
    this.doc = after
    this.seq++
    for (const listener of this.listeners) listener({ seq: this.seq, actor, patches, txId })
  }
}

const owns = (actor: Actor, { actor: author }: Entry) => author.id === actor.id || (author.kind === 'agent' && (!author.onBehalfOf || author.onBehalfOf === actor.id))
