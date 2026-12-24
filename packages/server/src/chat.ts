import { randomUUID } from 'node:crypto'
import { Agent, type AgentEvent, type AgentTool as PiTool } from '@earendil-works/pi-agent-core'
import type { ChatItem, ServerMessage } from '@any-draw/core'
import { z } from 'zod'
import { agentTools, chatInstructions, describe, type AgentContext, type AgentTool } from './agent-tools.ts'
import { findModel, type Ai } from './ai.ts'

type ChatMessage = Extract<ServerMessage, { type: 'chat' }>

/** 요청 하나에서 AI를 부르는 최대 횟수. 도구 호출을 끝없이 반복하며 요금을 쓰는 것을 막는다. */
export const MAX_TURNS = 12

/**
 * 도구 정의를 pi 형식으로 감싼다.
 * 어느 그림인지와 실행 취소 단위는 이미 알고 있으므로 AI에게 묻지 않는다. 그래서 AI는 다른 그림을 건드릴 수 없다.
 */
function toPi(tool: AgentTool, diagram: string, context: () => AgentContext): PiTool {
  const { diagram: _diagram, request: _request, ...shape } = tool.input.shape
  const input = z.object(shape)
  return {
    name: tool.name,
    label: tool.name,
    description: tool.description,
    parameters: z.toJSONSchema(input, { io: 'input' }),
    async execute(_id, raw) {
      const result = await tool.run({ ...input.parse(raw), diagram }, context())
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

  async send(text: string, modelId: string, selected?: string) {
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
      agent = this.agent ??= this.create(model)
      agent.state.model = model
      const target = selected && (room.doc.nodes[selected] || room.doc.edges[selected] || room.doc.groups[selected]) ? `<selected>${selected}</selected>\n` : ''
      await agent.prompt(`<diagram>${JSON.stringify(describe(room.doc))}</diagram>\n${target}\n${text}`)
    } catch (error) {
      if (agent === this.agent) this.push({ role: 'error', code: 'provider', text: (error as Error).message.slice(0, 300) })
    } finally {
      if (agent === this.agent) {
        this.busy = false
        this.emit()
      }
    }
  }

  stop() {
    if (this.agent) this.agent.abort()
    else this.busy = false
  }

  reset() {
    this.agent?.abort()
    this.agent = undefined
    this.items = []
    this.busy = false
    this.emit(0)
  }

  private create(model: Agent['state']['model']) {
    let turns = 0
    let speaking: Extract<ChatItem, { role: 'user' | 'assistant' }> | undefined
    const running = new Map<string, Extract<ChatItem, { role: 'tool' }>>()
    const context = () => ({ ...this.context, request: this.request })
    const agent = new Agent({
      initialState: { systemPrompt: chatInstructions, model, thinkingLevel: 'low', tools: agentTools.map((tool) => toPi(tool, this.diagram, context)) },
      streamFn: this.ai.models.streamSimple.bind(this.ai.models),
      identity: { attribution: null },
      sessionId: randomUUID(),
      toolExecution: 'sequential',
      finishTurn: async ({ toolResults }) => {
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
      } else if (event.type === 'message_end' && event.message.role === 'assistant' && event.message.stopReason === 'error') {
        const reason = event.message.errorMessage ?? ''
        // 제공사마다 오류 형식이 달라, 가장 흔한 키 오류만 골라 쉬운 안내로 바꾼다.
        if (/\b401\b|API key not valid/.test(reason)) this.push({ role: 'error', code: 'rejected' })
        else this.push({ role: 'error', code: 'provider', text: reason.slice(0, 300) })
      } else if (event.type === 'tool_execution_start') {
        const item = { role: 'tool' as const, name: event.toolName, state: 'running' as const }
        running.set(event.toolCallId, item)
        this.push(item)
      } else if (event.type === 'tool_execution_end') {
        const item = running.get(event.toolCallId)
        if (!item) return
        running.delete(event.toolCallId)
        item.state = event.isError ? 'failed' : 'done'
        this.emit(this.items.indexOf(item))
      }
    })
    return agent
  }
}
