import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { isBlank, type Actor, type ChatItem, type ClientMessage, type Doc, type Page, type ServerMessage, type Session } from '@chatdraw/core'
import { Agent, type AgentEvent, type AgentMessage, type AgentTool as PiTool } from '@earendil-works/pi-agent-core'
import { clampThinkingLevel, cleanupSessionResources } from '@earendil-works/pi-ai'
import { z } from 'zod'
import { agentTools, chatEdit, chatInstructions, describe, replyOf, setUp, startSchema, withIcon, type AgentContext, type AgentTool } from './agent-tools.ts'
import { findModel, type Ai } from './ai.ts'
import { Drawing } from './drawing.ts'
import { Outline } from './outline.ts'
import { askUser } from './question.ts'
import { webSearch } from './web-search.ts'

type ToolItem = Extract<ChatItem, { role: 'tool' }>
type ChatMessage = Extract<ServerMessage, { type: 'chat' }>

/** The most times the AI is called for one request. It keeps endless tool calls from running up costs. */
export const MAX_TURNS = 12

/** An empty diagram for which neither a person nor the AI has chosen a frame */
const lacksFrame = (doc: Doc) => isBlank(doc) && !doc.meta.chosen

/**
 * Wraps the tool definitions in pi's format.
 * The diagram and the undo unit are already known, so the AI is not asked for them. That also means it cannot touch another diagram.
 */
function toPi(tool: AgentTool, diagram: string, room: Session, context: (callId: string, input: Record<string, unknown>) => Promise<AgentContext>): PiTool {
  const { diagram: _diagram, request: _request, ...shape } = tool.input.shape
  const empty = isBlank(room.doc)
  const input = z.object(tool.name === 'edit_diagram' ? chatEdit(shape, empty) : shape)
  return {
    name: tool.name,
    label: tool.name,
    description: tool.description,
    parameters: z.toJSONSchema(input, { io: 'input' }),
    // The AI sometimes leaves out even required fields. Fill it in, so that a good drawing is not thrown away for that.
    ...(tool.name === 'edit_diagram' && {
      prepareArguments: (args) => {
        const { start, ...rest } = args as Record<string, object>
        const { template, title, lang: language } = room.doc.meta
        // Without a frame it would draw in the wrong one, so only then ask again.
        return { reply: '', outline: { groups: [], boxes: [], arrows: [] }, ...rest, ...(empty && (start || !lacksFrame(room.doc)) && { start: { template, title, language, ...start } }) }
      },
    }),
    async execute(id, raw) {
      const args = input.parse(raw)
      const result = await tool.run({ ...args, diagram }, await context(id, args))
      return { content: [{ type: 'text', text: JSON.stringify(result) }], details: undefined }
    },
  }
}

/** What a file of a conversation holds: what the person sees, and what the AI remembers. */
const savedSchema = z.object({ items: z.array(z.looseObject({ role: z.string() })), messages: z.array(z.looseObject({ role: z.string() })) })

/** Each request carries the whole diagram as it was then. Only the current one matters after a restart, and it comes with the next request. */
const withoutDiagram = (message: AgentMessage): AgentMessage => {
  if (message.role !== 'user' || typeof message.content === 'string') return message
  return { ...message, content: message.content.map((c) => (c.type === 'text' ? { ...c, text: c.text.replace(/^<diagram>.*<\/diagram>\n/, '') } : c)) }
}

/** The conversation about one diagram, kept in a file next to it. It knows nothing about the network and tells subscribers what changed. */
export class Chat {
  private items: ChatItem[] = []
  /** What the AI remembers from before the last start */
  private remembered: AgentMessage[] = []
  private path: string
  private running?: Promise<void>
  private saving = Promise.resolve()
  private busy = false
  private request = ''
  /** The web pages read for this request */
  private sources = new Map<string, Page>()
  private agent?: Agent
  /** The format of the drawing tool depends on whether the diagram is empty, and web search on the model, so they are created for each request. */
  private tools: (model: Agent['state']['model'], mayAsk: boolean) => PiTool[] = () => []
  /** The changes being shown right now. Tools run one at a time, so there are never two. */
  private drawing?: Drawing
  private listeners = new Set<(message: ChatMessage) => void>()
  private ai: Ai
  private diagram: string
  private context: AgentContext

  private constructor(ai: Ai, diagram: string, context: AgentContext, dir: string) {
    this.ai = ai
    this.diagram = diagram
    this.context = context
    this.path = join(dir, '.chats', `${diagram}.json`)
  }

  static async open(ai: Ai, diagram: string, context: AgentContext, dir: string) {
    const chat = new Chat(ai, diagram, context, dir)
    await chat.load()
    return chat
  }

  private async load() {
    try {
      const { items, messages } = savedSchema.parse(JSON.parse(await readFile(this.path, 'utf8')))
      this.items = items as unknown as ChatItem[]
      this.remembered = (messages as unknown as AgentMessage[]).map(withoutDiagram)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
      // The drawing still opens. The file is set aside, so that a new conversation does not overwrite it.
      console.error(`${this.path} is not a valid conversation:`, error)
      await rename(this.path, `${this.path}.broken`).catch(() => {})
    }
  }

  /** Saves between requests only, when every tool call has its result. Otherwise the AI could not go on from the file. */
  private save() {
    // The instructions and the tools come from this version of chatdraw, not from the file.
    const messages = (this.agent?.state.messages ?? this.remembered).filter((m) => m.role !== 'system')
    const text = this.items.length ? JSON.stringify({ items: this.items, messages }) : undefined
    this.saving = this.saving
      .then(async () => {
        if (!text) return await rm(this.path, { force: true })
        const dir = dirname(this.path)
        await mkdir(dir, { recursive: true, mode: 0o700 })
        // Diagrams can live in a project managed with Git. Conversations should not get in there by accident.
        await writeFile(join(dir, '.gitignore'), '*\n')
        await writeFile(`${this.path}.tmp`, text, { mode: 0o600 })
        await rename(`${this.path}.tmp`, this.path)
      })
      .catch((error) => console.error('Failed to save the conversation:', error))
  }

  /** Stops, and waits until the conversation is saved. */
  async close() {
    this.stop()
    // An AI that does not stop in time must not keep chatdraw from closing.
    await Promise.race([this.running, new Promise((done) => setTimeout(done, 2000).unref())])
    await this.saving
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

  /** actor is the person who asks. Only that person can undo what the AI draws for it. */
  send(message: Extract<ClientMessage, { type: 'chat' }>, actor: Actor) {
    if (this.busy) return
    this.busy = true
    this.context = { ...this.context, actor: { kind: 'agent', id: `agent:chat:${actor.id}`, name: 'AI', onBehalfOf: actor.id } }
    this.running = this.answer(message)
  }

  private async answer({ text, model: modelId, effort, selected, images = [], retry }: Extract<ClientMessage, { type: 'chat' }>) {
    this.request = randomUUID()
    this.sources.clear()
    // Trying again replaces the error, so that the same question does not pile up.
    if (retry && this.items.at(-1)?.role === 'error') {
      this.items.pop()
      this.emit()
    } else this.push({ role: 'user', text, ...(images.length && { images }) })
    this.save()
    let agent: Agent | undefined
    try {
      const model = await findModel(this.ai, modelId)
      const room = await this.context.rooms.open(this.diagram)
      if (!this.busy) return // The user stopped it during preparation.
      if (!model) return this.push({ role: 'error', code: 'key' })
      agent = this.agent ??= this.create(model, room)
      agent.state.model = model
      // The answer to a question is followed by a drawing, never by another question.
      agent.state.tools = this.tools(model, this.items.at(-2)?.role !== 'question')
      agent.state.thinkingLevel = clampThinkingLevel(model, effort)
      const target = selected && (room.doc.nodes[selected] || room.doc.edges[selected] || room.doc.groups[selected]) ? `<selected>${selected}</selected>\n` : ''
      await agent.prompt(
        `<diagram>${JSON.stringify(describe(room.doc))}</diagram>\n${target}\n${text}`,
        images.map((url) => ({ type: 'image', mimeType: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) })),
      )
      const last = this.items.at(-1)
      if (agent === this.agent && this.sources.size && last?.role === 'assistant') {
        last.sources = [...this.sources.values()]
        this.emit(this.items.length - 1)
      }
    } catch (error) {
      if (agent === this.agent) this.push({ role: 'error', code: 'provider', text: (error as Error).message.slice(0, 300), from: agent?.state.model.provider })
    } finally {
      // If it ended at the call limit, the provider may still be waiting for the next tool result.
      if (agent?.sessionId) cleanupSessionResources(agent.sessionId)
      if (agent === this.agent) {
        this.busy = false
        this.emit()
        this.save()
      }
    }
  }

  stop() {
    this.drawing?.stop()
    if (this.agent) this.agent.abort()
    else this.busy = false
  }

  reset() {
    this.drawing?.stop()
    this.agent?.abort()
    this.agent = undefined
    this.items = []
    this.remembered = []
    this.busy = false
    this.emit(0)
    this.save()
  }

  private create(model: Agent['state']['model'], session: Session) {
    let turns = 0
    let speaking: Extract<ChatItem, { role: 'user' | 'assistant' }> | undefined
    const running = new Map<string, ToolItem>()
    /** A drawing the AI is still writing. Once finished, it moves to running under the id of the tool call. */
    let writing: ToolItem | undefined
    const begin = (item: ToolItem, start: unknown, plan?: unknown) => {
      setUp(session, startSchema.safeParse(start).data ?? {}, this.context.actor, this.request)
      const steps = (item.steps = [] as NonNullable<ToolItem['steps']>)
      const { actor } = this.context
      const outline = Outline.of(session.doc, plan, actor)
      if (outline) item.frame = outline.frame
      return (this.drawing = new Drawing(actor, session.draft(actor, this.request), outline, {
        step: (step) => {
          steps.push(step)
          if (agent === this.agent) this.emit(this.items.indexOf(item))
        },
        // If it was undone while drawing, stop the request too, so that the AI does not draw it again.
        undone: () => agent === this.agent && this.stop(),
        ready: (change) => withIcon(change, (name) => this.context.rooms.findIcon(this.diagram, name)),
      }))
    }
    const settle = (item: ToolItem, state: 'done' | 'failed' | 'stopped') => {
      const { drawing } = this
      if (item.steps) this.drawing = undefined
      item.state = item.steps && drawing?.stopped ? 'stopped' : state
      // Stopping keeps what has been drawn so far, and failing removes the unfinished part.
      if (item.steps && item.state === 'failed') drawing?.discard()
      this.emit(this.items.indexOf(item))
    }
    const context = async (callId: string, { changes, start }: Record<string, unknown>): Promise<AgentContext> => {
      const base = { ...this.context, request: this.request }
      const item = running.get(callId)
      if (!Array.isArray(changes) || !item) return base
      const drawing = item.steps && this.drawing ? this.drawing : begin(item, start)
      await drawing.wait(changes)
      if (drawing.stopped) throw new Error('Stopped by the user')
      return { ...base, draft: drawing }
    }
    const onPages = (callId: string, pages: Page[]) => {
      const item = running.get(callId)
      if (!item || agent !== this.agent) return
      item.pages = pages
      for (const page of pages) this.sources.set(page.url, page)
      this.emit(this.items.indexOf(item))
    }
    this.tools = ({ provider, id }, mayAsk) => [
      ...agentTools.filter((tool) => tool.name !== 'open_diagram').map((tool) => toPi(tool, this.diagram, session, context)),
      ...webSearch(provider, id, this.ai.commands[provider], onPages),
      ...(mayAsk ? [askUser((question) => agent === this.agent && this.push({ role: 'question', ...question }))] : []),
    ]
    const agent = new Agent({
      initialState: { systemPrompt: chatInstructions, model, messages: this.remembered },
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
        if (this.items.at(-1)?.role === 'question') return { action: 'end' }
        if (++turns < MAX_TURNS || !toolResults.length) return
        if (agent === this.agent) this.push({ role: 'error', code: 'limit' })
        return { action: 'end' }
      },
    })
    agent.subscribe((event: AgentEvent) => {
      if (agent !== this.agent) return // Late news from a previous conversation, after a new one started
      if (event.type === 'agent_start') turns = 0
      else if (event.type === 'message_start') speaking = undefined
      else if (event.type === 'message_update' && event.assistantMessageEvent.type === 'text_delta' && event.assistantMessageEvent.delta) {
        if (!speaking) this.items.push((speaking = { role: 'assistant', text: '' }))
        speaking.text += event.assistantMessageEvent.delta
        this.emit(this.items.indexOf(speaking))
      } else if (event.type === 'message_update' && event.assistantMessageEvent.type.startsWith('toolcall_') && event.message.role === 'assistant') {
        const calls = event.message.content.filter((c) => c.type === 'toolCall')
        // If another tool comes first, its result may change the diagram, so wait for its turn.
        if (calls.length !== 1 || calls[0]!.name !== 'edit_diagram') return
        if (!writing) this.push((writing = { role: 'tool', name: 'edit_diagram', state: 'running' }))
        const args = calls[0]!.arguments as { changes?: unknown; start?: unknown; outline?: unknown }
        const { changes, start, outline } = args
        if (!Array.isArray(changes)) return
        if (!writing.steps) {
          // The frame should be written before the changes, but sometimes comes after. Then wait until it is finished. If it is missing, the tool rejects the call.
          const keys = Object.keys(args)
          const known = keys.indexOf('start') < keys.indexOf('changes') || event.assistantMessageEvent.type === 'toolcall_end'
          if (start ? !known : lacksFrame(session.doc)) return
          // A call that arrives in one piece needs no outline, because the finished drawing is already known.
          const early = event.assistantMessageEvent.type !== 'toolcall_end' && keys.indexOf('outline') < keys.indexOf('changes')
          begin(writing, start, early ? outline : undefined)
        }
        // The last change may still be being written.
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
        this.push({ role: 'error', code: 'provider', text: (event.message.errorMessage ?? '').slice(0, 300), from: event.message.provider })
      } else if (event.type === 'tool_execution_start') {
        if (running.has(event.toolCallId) || event.toolName === 'ask_user') return
        const { queries, question } = (event.args ?? {}) as { queries?: unknown; question?: unknown }
        const detail = Array.isArray(queries) ? queries.join(', ') : question
        const item: ToolItem = { role: 'tool', name: event.toolName, state: 'running', ...(typeof detail === 'string' && { detail }), ...(event.toolName === 'search_web' && { pages: [] }) }
        running.set(event.toolCallId, item)
        this.push(item)
      } else if (event.type === 'tool_execution_end') {
        const item = running.get(event.toolCallId)
        if (!item) return
        running.delete(event.toolCallId)
        settle(item, !event.isError ? 'done' : item.pages && agent.signal?.aborted ? 'stopped' : 'failed')
      }
    })
    return agent
  }
}
