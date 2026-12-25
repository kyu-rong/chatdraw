import { setTimeout as sleep } from 'node:timers/promises'
import { CommandError, agentCommandSchema, type Command, type Doc, type DrawStep, type Draft, type Session } from '@any-draw/core'

/** 변경 하나를 보여 주는 간격. 한꺼번에 도착해도 눈으로 따라갈 수 있게 한다. */
const STEP_MS = 120
/** 한꺼번에 도착한 변경을 나눠 보여 주는 최대 시간. AI가 그만큼 더 기다린다. */
const CATCH_UP_MS = 1500

/** 화면에 적을 한 줄. 지운 것의 이름은 지우기 전 그림에서 찾는다. */
function stepOf(change: Command, before: Doc, after: Doc): DrawStep {
  const id = 'id' in change && change.id ? change.id : change.type === 'connect' ? `${change.from}-${change.to}` : ''
  const doc = after.nodes[id] || after.edges[id] || after.groups[id] ? after : before
  const edge = doc.edges[id]
  const text = edge ? `${doc.nodes[edge.from]?.label} → ${doc.nodes[edge.to]?.label}` : (doc.nodes[id] ?? doc.groups[id])?.label
  return { type: change.type, id, text: text ?? after.meta.title }
}

/** AI가 쓰는 중인 변경을 도착한 순서대로 그림에 옮긴다. 옳고 그름의 최종 판단은 도구가 한다. */
export class Drawing {
  stopped = false
  private broken = false
  private arrived: unknown[] = []
  private shown: Command[] = []
  private pumping?: Promise<void>
  private draft: Draft
  private session: Session
  private on: { step(step: DrawStep): void; undone(): void; ready(change: Command): Promise<Command> }

  constructor(session: Session, draft: Draft, on: Drawing['on']) {
    this.session = session
    this.draft = draft
    this.on = on
  }

  private get behind() {
    return !this.stopped && !this.broken && this.shown.length < this.arrived.length
  }

  /** 여기까지는 완전히 도착했다. */
  feed(changes: unknown[]) {
    this.arrived = changes
    return (this.pumping ??= this.pump().finally(() => (this.pumping = undefined)))
  }

  /** 도착한 것을 모두 보여 줄 때까지 기다린다. */
  async finish(changes: unknown[]) {
    do await this.feed(changes)
    while (this.behind)
  }

  update(commands: Command[]) {
    const drawn = this.draft.update(commands)
    if (!drawn) this.on.undone()
    return drawn
  }

  discard() {
    this.stopped = true
    this.draft.discard()
  }

  private async pump() {
    while (this.behind) {
      const written = agentCommandSchema.safeParse(this.arrived[this.shown.length]).data as Command | undefined
      const change = written && (await this.on.ready(written).catch(() => undefined))
      // 잘못된 변경을 만나면 미리 보여 주기만 그만둔다. 이유는 도구가 AI에게 알린다.
      if (!change) return void (this.broken = true)
      if (this.stopped) return
      const before = this.session.doc
      try {
        if (!this.update([...this.shown, change])) return
      } catch (error) {
        if (!(error instanceof CommandError)) console.error(error)
        return void (this.broken = true)
      }
      this.shown.push(change)
      this.on.step(stepOf(change, before, this.session.doc))
      await sleep(Math.min(STEP_MS, CATCH_UP_MS / this.arrived.length))
    }
  }
}
