import { randomUUID } from 'node:crypto'
import type { ChatItem, Doc, Effort, ServerMessage, Session } from '@any-draw/core'
import { Agent, type AgentEvent, type AgentTool as PiTool } from '@earendil-works/pi-agent-core'
import { clampThinkingLevel, cleanupSessionResources } from '@earendil-works/pi-ai'
import { z } from 'zod'
import { agentTools, chatEdit, chatInstructions, describe, replyOf, setUp, startSchema, withIcon, type AgentContext, type AgentTool } from './agent-tools.ts'
import { findModel, type Ai } from './ai.ts'
import { Drawing } from './drawing.ts'

type ToolItem = Extract<ChatItem, { role: 'tool' }>
type ChatMessage = Extract<ServerMessage, { type: 'chat' }>

/** 요청 하나에서 AI를 부르는 최대 횟수. 도구 호출을 끝없이 반복하며 요금을 쓰는 것을 막는다. */
export const MAX_TURNS = 12

const isEmpty = (doc: Doc) => !Object.keys(doc.nodes).length
/** 사람도 AI도 아직 틀을 고르지 않은 빈 그림 */
const lacksFrame = (doc: Doc) => isEmpty(doc) && !doc.meta.chosen

/**
 * 도구 정의를 pi 형식으로 감싼다.
 * 어느 그림인지와 실행 취소 단위는 이미 알고 있으므로 AI에게 묻지 않는다. 그래서 AI는 다른 그림을 건드릴 수 없다.
 */
function toPi(tool: AgentTool, diagram: string, room: Session, context: (callId: string, input: Record<string, unknown>) => Promise<AgentContext>): PiTool {
  const { diagram: _diagram, request: _request, ...shape } = tool.input.shape
  const empty = isEmpty(room.doc)
  const input = z.object(tool.name === 'edit_diagram' ? chatEdit(shape, empty) : shape)
  return {
    name: tool.name,
    label: tool.name,
    description: tool.description,
    parameters: z.toJSONSchema(input, { io: 'input' }),
    // 필수라고 해도 AI가 빠뜨릴 때가 있다. 그 때문에 잘 그린 그림까지 지우지 않도록 채워 넣는다.
    ...(tool.name === 'edit_diagram' && {
      prepareArguments: (args) => {
        const { start, ...rest } = args as Record<string, object>
        const { template, title, lang: language } = room.doc.meta
        // 틀을 정하지 않은 채로는 엉뚱한 틀에 그리게 되므로, 그때만 다시 시킨다.
        return { reply: '', ...rest, ...(empty && (start || !lacksFrame(room.doc)) && { start: { template, title, language, ...start } }) }
      },
    }),
    async execute(id, raw) {
      const args = input.parse(raw)
      const result = await tool.run({ ...args, diagram }, await context(id, args))
      return { content: [{ type: 'text', text: JSON.stringify(result) }], details: undefined }
    },
  }
}

/** 한 사람이 그림 하나를 두고 나누는 대화. 네트워크를 모르며, 바뀐 부분을 구독자에게 알린다. */
export class Chat {
  // ponytail: 대화는 메모리에만 둔다. 서버를 다시 켜도 이어가야 하면 pi의 세션 저장을 쓴다.
  private items: ChatItem[] = []
  private busy = false
  private request = ''
  private agent?: Agent
  /** 빈 그림인지에 따라 그리기 도구의 형식이 달라, 요청마다 새로 만든다. */
  private tools: () => PiTool[] = () => []
  /** 지금 화면에 옮기고 있는 변경. 도구는 하나씩 실행하므로 동시에 둘이 되지 않는다. */
  private drawing?: Drawing
  private listeners = new Set<(message: ChatMessage) => void>()
  private ai: Ai
  private diagram: string
  private context: AgentContext

  constructor(ai: Ai, diagram: string, context: AgentContext) {
    this.ai = ai
    this.diagram = diagram
    this.context = context
  }

  subscribe(listener: (message: ChatMessage) => void) {
    this.listeners.add(listener)
    listener({ type: 'chat', from: 0, items: this.items, busy: this.busy })
    return () => void this.listeners.delete(listener)
  }

  private emit(from = this.items.length) {
    for (const listener of this.listeners) listener({ type: 'chat', from, items: this.items.slice(from), busy: this.busy })
  }

  private push(item: ChatItem) {
    this.items.push(item)
    this.emit(this.items.length - 1)
  }

  async send(text: string, modelId: string, effort: Effort, selected?: string) {
    if (this.busy) return
    this.busy = true
    this.request = randomUUID()
    this.push({ role: 'user', text })
    let agent: Agent | undefined
    try {
      const model = await findModel(this.ai, modelId)
      const room = await this.context.rooms.open(this.diagram)
      if (!this.busy) return // 준비하는 동안 사용자가 멈췄다.
      if (!model) return this.push({ role: 'error', code: 'key' })
      agent = this.agent ??= this.create(model, room)
      agent.state.model = model
      agent.state.tools = this.tools()
      agent.state.thinkingLevel = clampThinkingLevel(model, effort)
      const target = selected && (room.doc.nodes[selected] || room.doc.edges[selected] || room.doc.groups[selected]) ? `<selected>${selected}</selected>\n` : ''
      await agent.prompt(`<diagram>${JSON.stringify(describe(room.doc))}</diagram>\n${target}\n${text}`)
    } catch (error) {
      if (agent === this.agent) this.push({ role: 'error', code: 'provider', text: (error as Error).message.slice(0, 300) })
    } finally {
      // 횟수 제한으로 끝나면 제공사가 다음 도구 결과를 기다리고 있을 수 있다.
      if (agent?.sessionId) cleanupSessionResources(agent.sessionId)
      if (agent === this.agent) {
        this.busy = false
        this.emit()
      }
    }
  }

  stop() {
    if (this.drawing) this.drawing.stopped = true
    if (this.agent) this.agent.abort()
    else this.busy = false
  }

  reset() {
    if (this.drawing) this.drawing.stopped = true
    this.agent?.abort()
    this.agent = undefined
    this.items = []
    this.busy = false
    this.emit(0)
  }

  private create(model: Agent['state']['model'], session: Session) {
    let turns = 0
    let speaking: Extract<ChatItem, { role: 'user' | 'assistant' }> | undefined
    const running = new Map<string, ToolItem>()
    /** AI가 아직 쓰고 있는 그리기. 다 쓰면 도구 호출의 id로 running에 옮긴다. */
    let writing: ToolItem | undefined
    const begin = (item: ToolItem, start: unknown) => {
      setUp(session, startSchema.safeParse(start).data ?? {}, this.context.actor, this.request)
      const steps = (item.steps = [] as NonNullable<ToolItem['steps']>)
      return (this.drawing = new Drawing(session, session.draft(this.context.actor, this.request), {
        step: (step) => {
          steps.push(step)
          if (agent === this.agent) this.emit(this.items.indexOf(item))
        },
        // 그리는 도중에 취소했으면 AI가 다시 그리지 않도록 요청도 멈춘다.
        undone: () => agent === this.agent && this.stop(),
        ready: (change) => withIcon(change, (name) => this.context.rooms.findIcon(this.diagram, name)),
      }))
    }
    const settle = (item: ToolItem, state: 'done' | 'failed' | 'stopped') => {
      const { drawing } = this
      if (item.steps) this.drawing = undefined
      item.state = item.steps && drawing?.stopped ? 'stopped' : state
      // 멈추면 그때까지 그린 것을 남기고, 실패하면 그리다 만 것을 지운다.
      if (item.steps && item.state === 'failed') drawing?.discard()
      this.emit(this.items.indexOf(item))
    }
    const context = async (callId: string, { changes, start }: Record<string, unknown>): Promise<AgentContext> => {
      const base = { ...this.context, request: this.request }
      const item = running.get(callId)
      if (!Array.isArray(changes) || !item) return base
      const drawing = item.steps && this.drawing ? this.drawing : begin(item, start)
      await drawing.finish(changes)
      if (drawing.stopped) throw new Error('Stopped by the user')
      return { ...base, draft: drawing }
    }
    this.tools = () => agentTools.filter((tool) => tool.name !== 'open_diagram').map((tool) => toPi(tool, this.diagram, session, context))
    const agent = new Agent({
      initialState: { systemPrompt: chatInstructions, model },
      streamFn: this.ai.models.streamSimple.bind(this.ai.models),
      identity: { attribution: null },
      sessionId: randomUUID(),
      toolExecution: 'sequential',
      finishTurn: async ({ message, toolResults }) => {
        const reply = toolResults.length && !toolResults.some((r) => r.isError) && replyOf(message.content)
        if (reply) {
          if (agent === this.agent) this.push({ role: 'assistant', text: reply })
          return { action: 'end' }
        }
        if (++turns < MAX_TURNS || !toolResults.length) return
        if (agent === this.agent) this.push({ role: 'error', code: 'limit' })
        return { action: 'end' }
      },
    })
    agent.subscribe((event: AgentEvent) => {
      if (agent !== this.agent) return // 새 대화를 시작한 뒤 늦게 도착한 이전 대화의 소식
      if (event.type === 'agent_start') turns = 0
      else if (event.type === 'message_start') speaking = undefined
      else if (event.type === 'message_update' && event.assistantMessageEvent.type === 'text_delta' && event.assistantMessageEvent.delta) {
        if (!speaking) this.items.push((speaking = { role: 'assistant', text: '' }))
        speaking.text += event.assistantMessageEvent.delta
        this.emit(this.items.indexOf(speaking))
      } else if (event.type === 'message_update' && event.assistantMessageEvent.type.startsWith('toolcall_') && event.message.role === 'assistant') {
        const calls = event.message.content.filter((c) => c.type === 'toolCall')
        // 앞에 다른 도구가 있으면 그 결과에 따라 그림이 달라지므로, 차례가 올 때까지 기다린다.
        if (calls.length !== 1 || calls[0]!.name !== 'edit_diagram') return
        if (!writing) this.push((writing = { role: 'tool', name: 'edit_diagram', state: 'running' }))
        const args = calls[0]!.arguments as { changes?: unknown; start?: unknown }
        const { changes, start } = args
        if (!Array.isArray(changes)) return
        if (!writing.steps) {
          // 틀은 변경보다 먼저 쓰라고 했지만 뒤에 쓰기도 한다. 그때는 다 쓸 때까지 기다린다. 아예 없으면 도구가 거절한다.
          const keys = Object.keys(args)
          const known = keys.indexOf('start') < keys.indexOf('changes') || event.assistantMessageEvent.type === 'toolcall_end'
          if (start ? !known : lacksFrame(session.doc)) return
          begin(writing, start)
        }
        // 마지막 변경은 아직 쓰는 중일 수 있다.
        void this.drawing?.feed(event.assistantMessageEvent.type === 'toolcall_end' ? changes : changes.slice(0, -1))
      } else if (event.type === 'message_end' && event.message.role === 'assistant') {
        const call = event.message.content.find((c) => c.type === 'toolCall')
        const { stopReason } = event.message
        if (writing) {
          if (call && stopReason !== 'error' && stopReason !== 'aborted') running.set(call.id, writing)
          else settle(writing, stopReason === 'aborted' ? 'stopped' : 'failed')
          writing = undefined
        }
        if (stopReason !== 'error') return
        const reason = event.message.errorMessage ?? ''
        // 제공사마다 오류 형식이 달라, 가장 흔한 키 오류만 골라 쉬운 안내로 바꾼다.
        if (/\b401\b|API key not valid/.test(reason)) this.push({ role: 'error', code: 'rejected' })
        else this.push({ role: 'error', code: 'provider', text: reason.slice(0, 300) })
      } else if (event.type === 'tool_execution_start') {
        if (running.has(event.toolCallId)) return
        const queries = (event.args as { queries?: unknown } | undefined)?.queries
        const item: ToolItem = { role: 'tool', name: event.toolName, state: 'running', ...(Array.isArray(queries) && { detail: queries.join(', ') }) }
        running.set(event.toolCallId, item)
        this.push(item)
      } else if (event.type === 'tool_execution_end') {
        const item = running.get(event.toolCallId)
        if (!item) return
        running.delete(event.toolCallId)
        settle(item, event.isError ? 'failed' : 'done')
      }
    })
    return agent
  }
}
