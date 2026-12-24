import { execute, type Command } from './commands.ts'
import { diff, revert, type Actor, type Doc, type Patch } from './model.ts'

export interface Change {
  seq: number
  actor: Actor
  patches: Patch[]
  /** 낙관적으로 먼저 그린 클라이언트가 자기 변경을 알아보는 표시 */
  txId?: string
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
    const last = this.done.at(-1)
    // AI가 요청 하나를 여러 번에 나눠 처리해도 실행 취소는 한 번이면 되도록 합친다.
    const continues =
      options.request !== undefined && last?.request === options.request && last.actor.id === actor.id && last.after === before
    if (continues) last.after = after
    else this.done.push({ actor, request: options.request, before, after })
    // ponytail: 최근 200건만 보관한다. 더 길게 필요해지면 patch 로그로 바꾼다.
    if (this.done.length > 200) this.done.shift()
    this.undone = this.undone.filter((e) => !owns(actor, e))
    this.commit(actor, after, options.txId)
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

const owns = (actor: Actor, { actor: author }: Entry) =>
  author.id === actor.id || (author.kind === 'agent' && (!author.onBehalfOf || author.onBehalfOf === actor.id))
