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

/** `claude -p`가 한 줄씩 내보내는 소식 가운데 여기서 쓰는 것. */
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

/** 이전 대화는 글로 옮겨 함께 보낸다. 그래서 도중에 다른 회사의 모델로 바꿔도 이어진다. */
function promptOf({ messages }: TranscriptContext) {
  const talk = messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({ role: m.role, text: contentText(m.content) || (m.role === 'assistant' ? replyOf(m.content) : '') }))
    .filter((m) => m.text)
  const last = talk.pop()?.text ?? ''
  return talk.length ? `<conversation>\n${talk.map((m) => `${m.role}: ${m.text}`).join('\n\n')}\n</conversation>\n\n${last}` : last
}

/**
 * 요청 하나를 처리하는 Claude Code 프로세스.
 * Claude Code는 스스로 도구를 부르지만, 실행은 pi가 한다. 도구 호출이 끝나면 응답 하나를 마치고,
 * pi가 결과를 들고 다시 부를 때까지 Claude Code의 MCP 요청을 붙잡아 둔다.
 */
class Run {
  private child: ChildProcess
  private http: HttpServer
  private results = new Map<string, PromiseWithResolvers<ToolResultMessage>>()
  private model: Model<Api>
  private stream?: AssistantMessageEventStream
  private message!: AssistantMessage
  /** Claude의 블록 번호 → 메시지에서의 위치. 생각하는 과정은 옮기지 않으므로 서로 다르다. */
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
    // 파일과 명령을 다루는 기본 도구를 모두 끄고, 사용자의 다른 MCP와 훅도 불러오지 않는다.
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
    child.stdin.on('error', () => {}) // 바로 종료된 경우이며, 이유는 close에서 알린다.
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

  /** 다음 응답 하나를 stream에 적는다. 앞 응답이 도구를 불렀으면 그 결과부터 넘긴다. */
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
 * 이 컴퓨터에 설치된 Claude Code를 pi의 제공사로 쓴다. 로그인은 사용자가 Claude Code에서 직접 하며,
 * any-draw는 로그인 정보를 읽거나 보관하지 않는다.
 * ponytail: Windows에서 npm으로 설치한 claude.cmd는 spawn으로 실행되지 않는다. Windows를 지원할 때 처리한다.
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
                resolve(undefined) // 설치되어 있지 않다.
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
