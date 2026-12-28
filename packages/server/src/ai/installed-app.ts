import { randomUUID } from 'node:crypto'
import {
  contentText,
  createAssistantMessageEventStream,
  createProvider,
  registerSessionResourceCleanup,
  type Api,
  type AssistantMessage,
  type AssistantMessageEventStream,
  type ImageContent,
  type Model,
  type SimpleStreamOptions,
  type ToolResultMessage,
  type TranscriptContext,
  type UserMessage,
} from '@earendil-works/pi-ai'
import { replyOf } from './agent-tools.ts'
import { questionOf } from './question.ts'

/**
 * Earlier conversation is sent along as text, so it continues even after switching to another provider's model.
 * Pictures go next to the text, so the text says which message each one belongs to.
 */
export function promptOf({ messages }: TranscriptContext) {
  const images: ImageContent[] = []
  const mark = (content: UserMessage['content']) => (typeof content === 'string' ? [] : content.filter((c) => c.type === 'image')).map((image) => `[picture ${images.push(image)}] `).join('')
  const talk = messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({ role: m.role, text: m.role === 'user' ? mark(m.content) + contentText(m.content) : contentText(m.content) || replyOf(m.content) || questionOf(m.content) }))
    .filter((m) => m.text)
  const last = talk.pop()?.text ?? ''
  return { text: talk.length ? `<conversation>\n${talk.map((m) => `${m.role}: ${m.text}`).join('\n\n')}\n</conversation>\n\n${last}` : last, images }
}

export const emptyMessage = ({ api, provider, id }: Model<Api>): AssistantMessage => ({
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
 * An AI program on this computer that is handling one request.
 * It calls the tools itself, but pi runs them. So its answer is split at each tool call, and it waits until pi brings the result.
 */
export interface AppRun {
  /** Writes the next response to stream. If the last one called tools, their results are handed over first. */
  next(stream: AssistantMessageEventStream, results: ToolResultMessage[]): void
  fail(errorMessage: string, reason?: 'error' | 'aborted'): void
  close(): void
}

/** Offers an AI program installed on this computer as a pi provider. The user logs in through the program, and chatdraw never reads or stores the login. */
export function installedApp(app: {
  id: string
  name: string
  models: readonly Model<Api>[]
  signedIn(): Promise<boolean>
  start(model: Model<Api>, context: TranscriptContext, options: SimpleStreamOptions | undefined, onClose: () => void): Promise<AppRun>
}) {
  const { id: provider, name } = app
  const runs = new Map<string, AppRun>()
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
      let run: AppRun | undefined
      app
        .start(model, context, options, () => runs.get(id) === run && runs.delete(id))
        .then(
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
    id: provider,
    name,
    auth: {
      apiKey: {
        name,
        check: async () => ((await app.signedIn()) ? { type: 'api_key', source: name } : undefined),
        resolve: async () => ({ auth: {} }),
      },
    },
    models: app.models.map(({ compat: _, ...m }) => ({ ...m, api: provider, provider, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } })),
    api: { stream: streamSimple, streamSimple },
  })
}
