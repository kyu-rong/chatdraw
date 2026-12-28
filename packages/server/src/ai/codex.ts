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
  type Tool,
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
    item?: { type: string; text?: string; action?: { type: string; url?: string | null } | null; results?: { url?: unknown; title?: unknown }[] | null }
    turn?: { status: string; error?: { message: string } }
  }
}

/** Tools of Codex that are not needed to draw. Without them it cannot touch files, run commands or reach the user's other services. */
const UNUSED = ['shell_tool', 'unified_exec', 'image_generation', 'in_app_browser', 'multi_agent', 'apps', 'plugins']
export const QUIET = ['project_doc_max_bytes=0', ...UNUSED.map((name) => `features.${name}=false`)]

/** The parts of the Codex settings used here. The rest is ignored. */
interface Config {
  mcp_servers?: object
  model_provider?: string
  model_providers?: Record<string, { name?: string; requires_openai_auth?: boolean }>
}

/** Codex cuts the format of a tool above this size down to almost nothing, without saying so (compaction.rs in codex-rs/tools). */
const MAX_SCHEMA_BYTES = 5000
/** Descriptions are never cut, so the format of a large tool goes there as well. Otherwise Codex has to guess it and fails first. */
const toolOf = ({ name, description, parameters }: Tool) => {
  const format = JSON.stringify(parameters)
  return {
    type: 'function',
    name,
    description: Buffer.byteLength(format) > MAX_SCHEMA_BYTES ? `${description}\n\nThe arguments follow this JSON Schema exactly:\n${format}` : description,
    inputSchema: parameters,
  }
}

/** Settings of a conversation that leaves no trace and cannot reach files or the user's MCP servers */
export const withoutServers = ({ mcp_servers = {} }: Config) => ({
  ephemeral: true,
  environments: [],
  approvalPolicy: 'never',
  sandbox: 'read-only',
  config: { mcp_servers: Object.fromEntries(Object.keys(mcp_servers).map((name) => [name, { enabled: false }])) },
})

/** A `codex app-server` process and the requests sent to it */
export class AppServer {
  readonly child: ChildProcess
  private asked: PromiseWithResolvers<unknown>[] = []

  constructor(command: string, settings: string[], read: (line: Line) => void) {
    this.child = spawn(command, ['app-server', ...settings.flatMap((setting) => ['-c', setting])], { cwd: tmpdir(), stdio: 'pipe' })
    this.child.stdin!.on('error', () => {}) // It exited right away. close reports the reason.
    createInterface({ input: this.child.stdout! }).on('line', (text) => {
      let line: Line
      try {
        line = JSON.parse(text)
      } catch {
        return
      }
      if (line.method) read(line)
      else if (line.error) this.asked[line.id!]?.reject(new Error(line.error.message))
      else this.asked[line.id!]?.resolve(line.result)
    })
  }

  send(message: object) {
    this.child.stdin!.write(`${JSON.stringify(message)}\n`)
  }

  request<T>(method: string, params: object) {
    const answer = Promise.withResolvers<unknown>()
    this.send({ id: this.asked.push(answer) - 1, method, params })
    return answer.promise as Promise<T>
  }

  async open() {
    await this.request('initialize', { clientInfo: { name: 'chatdraw', title: 'chatdraw', version: '0.0.0' }, capabilities: { experimentalApi: true, requestAttestation: false } })
    this.send({ method: 'initialized' })
    return (await this.request<{ config: Config }>('config/read', {})).config
  }
}

/** Where Codex sends its requests, which can differ from the account it is signed in to */
export class CodexLink {
  /** The gateway in the user's Codex settings, or ChatGPT */
  via?: string | undefined
  /** The last request was turned down because of the account or key. Whether a key works is only known by using it. */
  refused = false
  readonly command: string

  constructor(command = 'codex') {
    this.command = command
  }

  private config() {
    return new Promise<Config>((resolve) => {
      const app = new AppServer(this.command, [], () => {})
      const done = (config: Config = {}) => {
        clearTimeout(late)
        app.child.kill()
        resolve(config)
      }
      const late = setTimeout(done, 5000)
      app.child.on('error', () => done()).on('close', () => done())
      app.open().then(done, () => done())
    })
  }

  /** Looks at the settings each time, since the user can change them while chatdraw is running. */
  async ready() {
    const { model_provider: id = 'openai', model_providers: all } = await this.config()
    const gateway = all?.[id]
    const use = (via?: string) => {
      if (via !== this.via) this.refused = false // The refusal was about the previous one.
      this.via = via
    }
    if (gateway && !gateway.requires_openai_auth) {
      use(gateway.name ?? id)
      return true
    }
    return new Promise<boolean>((resolve) =>
      execFile(this.command, ['login', 'status'], { timeout: 5000 }, (error, stdout, stderr) => {
        use(`${stdout}${stderr}`.includes('ChatGPT') ? 'ChatGPT' : undefined)
        resolve(!error)
      }),
    )
  }
}

/** Codex reports a refused account or key in words that depend on the provider. */
const REFUSED = /\b401\b|sign in again|log ?in again|not logged in|refresh token/i

/** The Codex process that handles one request */
class Run implements AppRun {
  private server: AppServer
  private link: CodexLink
  private model: Model<Api>
  private onClose: () => void
  private stream?: AssistantMessageEventStream
  private message!: AssistantMessage
  /** The Codex message being written as the last text block */
  private speaking?: string
  /** Tool calls waiting for a result → the number to answer with */
  private calls = new Map<string, number>()
  /** What arrived while pi was running a tool. Codex can call several tools at once. */
  private early: Line[] = []
  private errors = ''

  constructor(link: CodexLink, model: Model<Api>, context: TranscriptContext, options: SimpleStreamOptions | undefined, onClose: () => void) {
    this.link = link
    this.model = model
    this.onClose = onClose
    this.server = new AppServer(link.command, ['web_search="disabled"', ...QUIET], (line) => this.read(line))
    const { child } = this.server
    child.stderr!.on('data', (chunk) => (this.errors = (this.errors + chunk).slice(-300)))
    child.on('error', (error) => this.fail(error.message))
    child.on('close', (code) => this.fail(this.errors.trim() || `exited with code ${code}`))
    this.ask(context, options).catch((error: Error) => this.fail(error.message))
  }

  private async ask(context: TranscriptContext, options?: SimpleStreamOptions) {
    const { server } = this
    const config = await server.open()
    const system = getInitialSystemMessage(context.messages)
    const { thread } = await server.request<{ thread: { id: string } }>('thread/start', {
      ...withoutServers(config),
      model: this.model.id,
      baseInstructions: system ? getSystemMessageText(system) : '',
      dynamicTools: getCurrentTools(context.messages).map(toolOf),
    })
    const { text, images } = promptOf(context)
    await server.request('turn/start', {
      threadId: thread.id,
      effort: options?.reasoning ?? 'low',
      input: [{ type: 'text', text, text_elements: [] }, ...images.map(({ mimeType, data }) => ({ type: 'image', url: `data:${mimeType};base64,${data}` }))],
    })
  }

  next(stream: AssistantMessageEventStream, results: ToolResultMessage[]) {
    this.stream = stream
    this.speaking = undefined
    this.message = emptyMessage(this.model)
    stream.push({ type: 'start', partial: this.message })
    for (const { toolCallId, content, isError } of results) {
      this.server.send({ id: this.calls.get(toolCallId), result: { contentItems: [{ type: 'inputText', text: contentText(content) }], success: !isError } })
      this.calls.delete(toolCallId)
    }
    for (const line of this.early.splice(0)) this.read(line)
  }

  fail(errorMessage: string, reason: 'error' | 'aborted' = 'error') {
    const refused = REFUSED.test(errorMessage)
    if (this.stream && refused) this.link.refused = true
    this.stream?.push({ type: 'error', reason, error: { ...this.message, stopReason: reason, errorMessage: `Codex${refused ? ' refused' : ''}: ${errorMessage}` } })
    this.stream = undefined
    this.close()
  }

  close() {
    this.onClose()
    this.server.child.kill()
  }

  private finish(reason: 'toolUse' | 'stop') {
    const { stream, message } = this
    this.link.refused = false
    this.stream = undefined
    message.stopReason = reason
    stream!.push({ type: 'done', reason, message })
  }

  private read(line: Line) {
    const { id, method, params = {} } = line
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
    } else if (id !== undefined) this.server.send({ id, error: { code: -32601, message: 'Not supported' } }) // Never leaves Codex waiting for an answer.
  }
}

/**
 * Uses the Codex installed on this computer as a pi provider, through the server Codex has for other apps.
 * It follows the user's own Codex settings, including which account or gateway Codex sends requests to.
 * ponytail: spawn cannot run codex.cmd installed by npm on Windows. Handle it when Windows is supported.
 */
export const codexProvider = (models: readonly Model<Api>[], link: CodexLink) =>
  installedApp({
    id: 'codex',
    name: 'Codex',
    models,
    signedIn: () => link.ready(),
    start: async (...request) => new Run(link, ...request),
  })
