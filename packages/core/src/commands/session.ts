import { applyPatches, diff, repair, revert, type Actor, type Doc, type Patch } from '../model/model.ts'
import { execute, type Command } from './commands.ts'

export interface Change {
  seq: number
  actor: Actor
  patches: Patch[]
  /** 낙관적으로 먼저 그린 클라이언트가 자기 변경을 알아보는 표시 */
  txId?: string
}

/** 아직 끝나지 않은 AI의 변경 묶음 */
export interface Draft {
  /** 지금까지 도착한 변경 전체로 다시 그린다. 그리는 도중 사용자가 취소했으면 아무것도 하지 않고 false를 돌려준다. */
  update(commands: Command[]): boolean
  /** 이 묶음이 그린 것을 모두 되돌린다. */
  discard(): void
}

interface Entry {
  actor: Actor
  request?: string
  before: Doc
  after: Doc
}

/**
 * 하나의 그림에 대한 단일 진실 원천. 변경 순서는 여기서만 정해진다.
 * 네트워크와 파일을 모르므로 서버, 테스트, 단독 실행 앱에서 그대로 쓸 수 있다.
 */
export class Session {
  doc: Doc
  seq = 0
  private done: Entry[] = []
  private undone: Entry[] = []
  private listeners = new Set<(change: Change) => void>()

  constructor(doc: Doc) {
    this.doc = doc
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
   * AI가 변경을 쓰는 동안 도착한 데까지 보여 준다.
   * 이어 붙이지 않고 매번 처음 문서에서 다시 실행하므로, 다 그린 모양이 한 번에 그린 것과 같다.
   */
  draft(actor: Actor, request: string): Draft {
    const base = this.doc
    let drawn = base
    let entry: Entry | undefined
    const show = (after: Doc) => {
      // 그리는 동안 사람이 고친 것은 새로 그린 결과 위에 그대로 얹는다.
      const next = repair(applyPatches(after, diff(drawn, this.doc)))
      drawn = after
      this.commit(actor, next)
    }
    return {
      update: (commands) => {
        if (entry && !this.done.includes(entry)) return false
        const after = execute(base, commands, actor)
        if (entry) entry.after = after
        else entry = this.record(actor, base, after, request)
        show(after)
        return true
      },
      discard: () => {
        if (!entry || !this.done.includes(entry)) return
        // 같은 요청의 앞선 변경과 합쳐져 있으면 앞선 변경은 남긴다.
        if (entry.before === base) this.done.splice(this.done.indexOf(entry), 1)
        else entry.after = base
        this.commit(actor, revert(this.doc, base, drawn))
      },
    }
  }

  /** 보관해 둔 그림으로 통째로 바꾼다. 다른 변경처럼 한 번에 취소할 수 있다. */
  restore(actor: Actor, doc: Doc) {
    this.record(actor, this.doc, doc)
    this.commit(actor, doc)
  }

  private record(actor: Actor, before: Doc, after: Doc, request?: string): Entry {
    const last = this.done.at(-1)
    // AI가 요청 하나를 여러 번에 나눠 처리해도 실행 취소는 한 번이면 되도록 합친다.
    const continues = request !== undefined && last?.request === request && last.actor.id === actor.id && last.after === before
    const entry = continues ? last : { actor, request, before, after }
    entry.after = after
    if (!continues) this.done.push(entry)
    // ponytail: 최근 200건만 보관한다. 더 길게 필요해지면 patch 로그로 바꾼다.
    if (this.done.length > 200) this.done.shift()
    this.undone = this.undone.filter((e) => !owns(actor, e))
    return entry
  }

  /** 자신과 자신이 부른 AI, 그리고 요청자를 알 수 없는 MCP의 AI가 만든 변경만 되돌린다. 다른 사람의 작업은 취소하지 않는다. */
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
