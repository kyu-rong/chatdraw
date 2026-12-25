import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createServer, type Server as HttpServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { createInterface } from 'node:readline'
import {
  contentText,
  createAssistantMessageEventStream,
  createProvider,
  getCurrentTools,
  getInitialSystemMessage,
  getSystemMessageText,
  parseStreamingJson,
  registerSessionResourceCleanup,
  type Api,
  type AssistantMessage,
  type AssistantMessageEventStream,
  type Model,
  type SimpleStreamOptions,
  type ToolCall,
  type ToolResultMessage,
  type TranscriptContext,
} from '@earendil-works/pi-ai'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { replyOf } from './agent-tools.ts'

/** The events used here, among those `claude -p` prints line by line. */
interface Line {
  type: string
  is_error?: boolean
  result?: string
  event?: {
    type: string
    index: number
    content_block?: { type: string; id: string; name: string }
    delta?: { type?: string; text?: string; partial_json?: string; stop_reason?: string }
    usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number }
  }
}

const SERVER = 'any-draw'
const PREFIX = `mcp__${SERVER}__`

/** Earlier conversation is sent along as text, so it continues even after switching to another provider's model. */
function promptOf({ messages }: TranscriptContext) {
  const talk = messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({ role: m.role, text: contentText(m.content) || (m.role === 'assistant' ? replyOf(m.content) : '') }))
    .filter((m) => m.text)
  const last = talk.pop()?.text ?? ''
  return talk.length ? `<conversation>\n${talk.map((m) => `${m.role}: ${m.text}`).join('\n\n')}\n</conversation>\n\n${last}` : last
}

/**
 * The Claude Code process that handles one request.
 * Claude Code calls the tools itself, but pi runs them. When a tool call is written, one response ends,
 * and the MCP request from Claude Code is held until pi calls again with the result.
 */
class Run {
  private child: ChildProcess
  private http: HttpServer
  private results = new Map<string, PromiseWithResolvers<ToolResultMessage>>()
  private model: Model<Api>
  private stream?: AssistantMessageEventStream
  private message!: AssistantMessage
  /** Claude's block number → position in the message. They differ because thinking is not passed on. */
  private blocks = new Map<number, { at: number; json: string }>()
  private errors = ''
  private onClose: () => void

  static async start(command: string, model: Model<Api>, context: TranscriptContext, options: SimpleStreamOptions | undefined, onClose: () => void) {
    const tools = getCurrentTools(context.messages).map(({ name, description, parameters }) => ({ name, description, inputSchema: parameters as { type: 'object' } }))
    const path = `/${randomUUID()}`
    let run: Run
    const http = createServer(async (req, res) => {
      if (req.url !== path) return void res.writeHead(404).end()
      const mcp = new Server({ name: SERVER, version: '0.0.0' }, { capabilities: { tools: {} } })
      mcp.setRequestHandler(ListToolsRequestSchema, () => ({ tools }))
      mcp.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
        const { content, isError } = await run.result(String(params._meta?.['claudecode/toolUseId'])).promise
        return { content: [{ type: 'text', text: contentText(content) }], isError }
      })
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
      res.on('close', () => void mcp.close())
      await mcp.connect(transport as Parameters<Server['connect']>[0])
      await transport.handleRequest(req, res)
    })
    await new Promise<void>((resolve, reject) => http.once('error', reject).listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}${path}`
    const system = getInitialSystemMessage(context.messages)
    // Turns off all built-in tools that touch files and commands, and does not load the user's other MCP servers or hooks.
    const child = spawn(
      command,
      [
        '-p',
        '--model',
        model.id,
        '--effort',
        options?.reasoning ?? 'low',
        '--system-prompt',
        system ? getSystemMessageText(system) : '',
        '--tools',
        '',
        '--strict-mcp-config',
        '--mcp-config',
        JSON.stringify({ mcpServers: { [SERVER]: { type: 'http', url } } }),
        '--allowedTools',
        `mcp__${SERVER}`,
        '--setting-sources',
        '',
        '--disable-slash-commands',
        '--no-session-persistence',
        '--output-format',
        'stream-json',
        '--include-partial-messages',
        '--verbose',
      ],
      { cwd: tmpdir(), stdio: 'pipe' },
    )
    run = new Run(child, http, model, onClose)
    child.stdin.on('error', () => {}) // It exited right away. close reports the reason.
    child.stdin.end(promptOf(context))
    return run
  }

  private constructor(child: ChildProcess, http: HttpServer, model: Model<Api>, onClose: () => void) {
    this.child = child
    this.http = http
    this.model = model
    this.onClose = onClose
    child.stderr!.on('data', (chunk) => (this.errors = (this.errors + chunk).slice(-300)))
    child.on('error', (error) => this.fail(error.message))
    child.on('close', (code) => this.fail(this.errors.trim() || `Claude Code exited with code ${code}`))
    createInterface({ input: child.stdout! }).on('line', (line) => {
      let parsed: Line
      try {
        parsed = JSON.parse(line)
      } catch {
        return
      }
      this.read(parsed)
    })
  }

  private result(id: string) {
    const waiting = this.results.get(id) ?? Promise.withResolvers<ToolResultMessage>()
    this.results.set(id, waiting)
    return waiting
  }

  /** Writes the next response to stream. If the last one called tools, their results are handed over first. */
  next(stream: AssistantMessageEventStream, results: ToolResultMessage[]) {
    this.stream = stream
    this.blocks.clear()
    this.message = emptyMessage(this.model)
    stream.push({ type: 'start', partial: this.message })
    for (const result of results) this.result(result.toolCallId).resolve(result)
  }

  fail(errorMessage: string, reason: 'error' | 'aborted' = 'error') {
    this.stream?.push({ type: 'error', reason, error: { ...this.message, stopReason: reason, errorMessage } })
    this.stream = undefined
    this.close()
  }

  close() {
    this.onClose()
    this.child.kill()
    this.http.closeAllConnections()
    this.http.close()
  }

  private read({ type, event, is_error, result }: Line) {
    const { stream, message: partial } = this
    if (!stream) return
    if (type === 'result') return this.fail(is_error && result ? result : 'Claude Code stopped without an answer')
    if (type !== 'stream_event' || !event) return
    const block = this.blocks.get(event.index)
    const content = block && partial.content[block.at]
    if (event.type === 'content_block_start') {
      const { type: kind, id, name } = event.content_block!
      const contentIndex = partial.content.length
      if (kind === 'text') partial.content.push({ type: 'text', text: '' })
      else if (kind === 'tool_use') partial.content.push({ type: 'toolCall', id, name: name.replace(PREFIX, ''), arguments: {} })
      else return
      this.blocks.set(event.index, { at: contentIndex, json: '' })
      stream.push({ type: kind === 'text' ? 'text_start' : 'toolcall_start', contentIndex, partial })
    } else if (event.type === 'content_block_delta' && block) {
      if (content?.type === 'text') {
        const delta = event.delta?.text ?? ''
        content.text += delta
        stream.push({ type: 'text_delta', contentIndex: block.at, delta, partial })
      } else if (content?.type === 'toolCall') {
        const delta = event.delta?.partial_json ?? ''
        block.json += delta
        content.arguments = parseStreamingJson<ToolCall['arguments']>(block.json)
        stream.push({ type: 'toolcall_delta', contentIndex: block.at, delta, partial })
      }
    } else if (event.type === 'content_block_stop' && block) {
      if (content?.type === 'text') stream.push({ type: 'text_end', contentIndex: block.at, content: content.text, partial })
      else if (content?.type === 'toolCall') stream.push({ type: 'toolcall_end', contentIndex: block.at, toolCall: content, partial })
    } else if (event.type === 'message_delta') {
      const reason = event.delta?.stop_reason
      partial.stopReason = reason === 'tool_use' ? 'toolUse' : reason === 'max_tokens' ? 'length' : 'stop'
      const { input_tokens: input = 0, output_tokens: output = 0, cache_read_input_tokens: cacheRead = 0, cache_creation_input_tokens: cacheWrite = 0 } = event.usage ?? {}
      Object.assign(partial.usage, { input, output, cacheRead, cacheWrite, totalTokens: input + output + cacheRead + cacheWrite })
    } else if (event.type === 'message_stop') {
      const reason = partial.stopReason as 'toolUse' | 'length' | 'stop'
      this.stream = undefined
      stream.push({ type: 'done', reason, message: partial })
      if (reason !== 'toolUse') this.close()
    }
  }
}

const emptyMessage = ({ api, provider, id }: Model<Api>): AssistantMessage => ({
  role: 'assistant',
  content: [],
  api,
  provider,
  model: id,
  stopReason: 'stop',
  timestamp: Date.now(),
  usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
})

/**
 * Uses the Claude Code installed on this computer as a pi provider. The user logs in through Claude Code itself,
 * and any-draw never reads or stores the login.
 * ponytail: spawn cannot run claude.cmd installed by npm on Windows. Handle it when Windows is supported.
 */
export function claudeCodeProvider(models: readonly Model<Api>[], command = 'claude') {
  const runs = new Map<string, Run>()
  registerSessionResourceCleanup((id) => (id === undefined ? [...runs.values()] : [runs.get(id)]).forEach((run) => run?.close()))

  const streamSimple = (model: Model<Api>, context: TranscriptContext, options?: SimpleStreamOptions) => {
    const stream = createAssistantMessageEventStream()
    const id = options?.sessionId ?? randomUUID()
    const answered = context.messages.slice(context.messages.findLastIndex((m) => m.role === 'assistant') + 1).filter((m) => m.role === 'toolResult')
    const going = runs.get(id)
    if (going && answered.length) going.next(stream, answered)
    else {
      going?.close()
      const { signal } = options ?? {}
      let run: Run | undefined
      Run.start(command, model, context, options, () => runs.get(id) === run && runs.delete(id)).then(
        (started) => {
          run = started
          runs.set(id, run)
          run.next(stream, [])
          const abort = () => started.fail('Stopped by the user', 'aborted')
          if (signal?.aborted) abort()
          else signal?.addEventListener('abort', abort, { once: true })
        },
        (error: Error) => stream.push({ type: 'error', reason: 'error', error: { ...emptyMessage(model), stopReason: 'error', errorMessage: error.message } }),
      )
    }
    return stream
  }

  return createProvider({
    id: 'claude-code',
    name: 'Claude Code',
    auth: {
      apiKey: {
        name: 'Claude Code',
        check: () =>
          new Promise((resolve) => {
            execFile(command, ['auth', 'status', '--json'], { timeout: 5000 }, (_error, stdout) => {
              try {
                resolve(JSON.parse(stdout).loggedIn ? { type: 'api_key', source: 'Claude Code' } : undefined)
              } catch {
                resolve(undefined) // It is not installed.
              }
            })
          }),
        resolve: async () => ({ auth: {} }),
      },
    },
    models: models.map(({ compat: _, ...m }) => ({ ...m, api: 'claude-code', provider: 'claude-code', cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } })),
    api: { stream: streamSimple, streamSimple },
  })
}
