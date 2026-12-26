import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { tmpdir } from 'node:os'
import { createInterface } from 'node:readline'
import {
  contentText,
  getCurrentTools,
  getInitialSystemMessage,
  getSystemMessageText,
  type Api,
  type AssistantMessage,
  type AssistantMessageEventStream,
  type Model,
  type SimpleStreamOptions,
  type ToolCall,
  type ToolResultMessage,
  type TranscriptContext,
} from '@earendil-works/pi-ai'
import { emptyMessage, installedApp, promptOf, type AppRun } from './installed-app.ts'

/** The messages used here, among those `codex app-server` prints line by line. Run `codex app-server generate-ts` to see them all. */
interface Line {
  id?: number
  method?: string
  result?: unknown
  error?: { message: string }
  params?: {
    itemId?: string
    delta?: string
    callId?: string
    tool?: string
    arguments?: ToolCall['arguments']
    turn?: { status: string; error?: { message: string } }
  }
}

/** Tools of Codex that are not needed to draw. Without them it cannot touch files, run commands or reach the user's other services. */
const UNUSED = ['shell_tool', 'unified_exec', 'image_generation', 'in_app_browser', 'multi_agent', 'apps', 'plugins']

/** The Codex process that handles one request */
class Run implements AppRun {
  private child: ChildProcess
  private model: Model<Api>
  private onClose: () => void
  private stream?: AssistantMessageEventStream
  private message!: AssistantMessage
  /** The Codex message being written as the last text block */
  private speaking?: string
  private asked: PromiseWithResolvers<unknown>[] = []
  /** Tool calls waiting for a result → the number to answer with */
  private calls = new Map<string, number>()
  /** What arrived while pi was running a tool. Codex can call several tools at once. */
  private early: Line[] = []
  private errors = ''

  constructor(command: string, model: Model<Api>, context: TranscriptContext, options: SimpleStreamOptions | undefined, onClose: () => void) {
    this.model = model
    this.onClose = onClose
    const settings = ['web_search="disabled"', 'project_doc_max_bytes=0', ...UNUSED.map((name) => `features.${name}=false`)]
    this.child = spawn(command, ['app-server', ...settings.flatMap((setting) => ['-c', setting])], { cwd: tmpdir(), stdio: 'pipe' })
    this.child.stdin!.on('error', () => {}) // It exited right away. close reports the reason.
    this.child.stderr!.on('data', (chunk) => (this.errors = (this.errors + chunk).slice(-300)))
    this.child.on('error', (error) => this.fail(error.message))
    this.child.on('close', (code) => this.fail(this.errors.trim() || `exited with code ${code}`))
    createInterface({ input: this.child.stdout! }).on('line', (line) => {
      let parsed: Line
      try {
        parsed = JSON.parse(line)
      } catch {
        return
      }
      this.read(parsed)
    })
    this.ask(context, options).catch((error: Error) => this.fail(error.message))
  }

  private send(message: object) {
    this.child.stdin!.write(`${JSON.stringify(message)}\n`)
  }

  private request<T>(method: string, params: object) {
    const answer = Promise.withResolvers<unknown>()
    this.send({ id: this.asked.push(answer) - 1, method, params })
    return answer.promise as Promise<T>
  }

  private async ask(context: TranscriptContext, options?: SimpleStreamOptions) {
    await this.request('initialize', { clientInfo: { name: 'chatdraw', title: 'chatdraw', version: '0.0.0' }, capabilities: { experimentalApi: true, requestAttestation: false } })
    this.send({ method: 'initialized' })
    const { config } = await this.request<{ config: { mcp_servers?: object } }>('config/read', {})
    const system = getInitialSystemMessage(context.messages)
    const { thread } = await this.request<{ thread: { id: string } }>('thread/start', {
      model: this.model.id,
      ephemeral: true,
      environments: [],
      approvalPolicy: 'never',
      sandbox: 'read-only',
      config: { mcp_servers: Object.fromEntries(Object.keys(config.mcp_servers ?? {}).map((name) => [name, { enabled: false }])) },
      baseInstructions: system ? getSystemMessageText(system) : '',
      dynamicTools: getCurrentTools(context.messages).map(({ name, description, parameters }) => ({ type: 'function', name, description, inputSchema: parameters })),
    })
    await this.request('turn/start', { threadId: thread.id, effort: options?.reasoning ?? 'low', input: [{ type: 'text', text: promptOf(context), text_elements: [] }] })
  }

  next(stream: AssistantMessageEventStream, results: ToolResultMessage[]) {
    this.stream = stream
    this.speaking = undefined
    this.message = emptyMessage(this.model)
    stream.push({ type: 'start', partial: this.message })
    for (const { toolCallId, content, isError } of results) {
      this.send({ id: this.calls.get(toolCallId), result: { contentItems: [{ type: 'inputText', text: contentText(content) }], success: !isError } })
      this.calls.delete(toolCallId)
    }
    for (const line of this.early.splice(0)) this.read(line)
  }

  fail(errorMessage: string, reason: 'error' | 'aborted' = 'error') {
    this.stream?.push({ type: 'error', reason, error: { ...this.message, stopReason: reason, errorMessage: `Codex: ${errorMessage}` } })
    this.stream = undefined
    this.close()
  }

  close() {
    this.onClose()
    this.child.kill()
  }

  private finish(reason: 'toolUse' | 'stop') {
    const { stream, message } = this
    this.stream = undefined
    message.stopReason = reason
    stream!.push({ type: 'done', reason, message })
  }

  private read(line: Line) {
    const { id, method, params = {}, result, error } = line
    if (!method) return error ? this.asked[id!]?.reject(new Error(error.message)) : this.asked[id!]?.resolve(result)
    const { stream, message: partial } = this
    if (!stream) return void this.early.push(line)
    if (method === 'item/agentMessage/delta') {
      const { itemId, delta = '' } = params
      if (this.speaking !== itemId) {
        this.speaking = itemId
        partial.content.push({ type: 'text', text: '' })
        stream.push({ type: 'text_start', contentIndex: partial.content.length - 1, partial })
      }
      const content = partial.content.at(-1)
      if (content?.type !== 'text') return
      content.text += delta
      stream.push({ type: 'text_delta', contentIndex: partial.content.length - 1, delta, partial })
    } else if (method === 'item/tool/call') {
      // Codex sends a call only once it is fully written, so the drawing appears in one go.
      const toolCall: ToolCall = { type: 'toolCall', id: params.callId!, name: params.tool!, arguments: params.arguments ?? {} }
      this.calls.set(toolCall.id, id!)
      const contentIndex = partial.content.push(toolCall) - 1
      stream.push({ type: 'toolcall_start', contentIndex, partial })
      stream.push({ type: 'toolcall_end', contentIndex, toolCall, partial })
      this.finish('toolUse')
    } else if (method === 'turn/completed') {
      const { status, error: reason } = params.turn!
      if (status !== 'completed') return this.fail(reason?.message ?? status)
      this.finish('stop')
      this.close()
    } else if (id !== undefined) this.send({ id, error: { code: -32601, message: 'Not supported' } }) // Never leaves Codex waiting for an answer.
  }
}

/**
 * Uses the Codex installed on this computer as a pi provider, through the server Codex has for other apps.
 * It follows the user's own Codex settings, including which account or gateway Codex sends requests to.
 * ponytail: spawn cannot run codex.cmd installed by npm on Windows. Handle it when Windows is supported.
 */
export const codexProvider = (models: readonly Model<Api>[], command = 'codex') =>
  installedApp({
    id: 'codex',
    name: 'Codex',
    models,
    signedIn: () => new Promise((resolve) => execFile(command, ['login', 'status'], { timeout: 5000 }, (error) => resolve(!error))),
    start: async (...request) => new Run(command, ...request),
  })
