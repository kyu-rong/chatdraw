import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { efforts, type AiStatus } from '@chatdraw/core'
import { createModels, getSupportedThinkingLevels, type Credential, type CredentialStore, type Models } from '@earendil-works/pi-ai'
import { anthropicProvider } from '@earendil-works/pi-ai/providers/anthropic'
import { googleProvider } from '@earendil-works/pi-ai/providers/google'
import { openaiProvider } from '@earendil-works/pi-ai/providers/openai'
import { openrouterProvider } from '@earendil-works/pi-ai/providers/openrouter'
import { xaiProvider } from '@earendil-works/pi-ai/providers/xai'
import { claudeCodeProvider } from './claude-code.ts'
import { CodexLink, codexProvider } from './codex.ts'

export interface Ai {
  models: Models
  credentials: CredentialStore
  /** Models to show. The first one of each provider is the default. */
  offered: Record<string, string[]>
  /** Models available to the account logged in with ChatGPT. They depend on the plan, so this holds what OpenAI answered. */
  chatgpt?: string[]
  codex: CodexLink
  /** The programs of the apps installed on this computer, by provider */
  commands: Record<string, string>
  /** Starts a provider's login and returns the address to open in the browser. done resolves when the login ends. */
  login(provider: string): Promise<string>
  loggingIn: Map<string, { stop: AbortController; done: Promise<unknown> }>
}

const offered = {
  'claude-code': ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-fable-5-2', 'claude-haiku-5-5'],
  codex: ['gpt-6-sol', 'gpt-6-astra', 'gpt-6-luna'],
  openai: ['gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-6.1-terra'],
  google: ['gemini-4-hydrogen', 'gemini-4-argon', 'gemini-3.8-flash'],
  xai: ['grok-4.7', 'grok-4.3'],
  openrouter: ['anthropic/claude-sonnet-5.6', 'openai/gpt-6.2-sol', 'google/gemini-4-hydrogen', 'x-ai/grok-4.7'],
  anthropic: ['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-haiku-5-5'],
}

/**
 * Providers with browser login, and the name on their button. Only those that allow login from other apps are listed.
 * pi also has a Claude login, but Anthropic does not allow it in other products, so Claude subscriptions go through Claude Code.
 * pi has a Grok login too, but xAI does not document that other apps may use it.
 */
export const logins: Record<string, string> = { openai: 'ChatGPT', openrouter: 'OpenRouter' }
/** AI programs on this computer that can draw, and the command that opens each to sign in */
const apps: Record<string, string> = { 'claude-code': 'claude', codex: 'codex' }
const LOGIN_MS = 5 * 60_000

/** Stores keys only in a file on this computer, readable only by its owner. */
export class FileCredentials implements CredentialStore {
  private path: string
  private last: Promise<unknown> = Promise.resolve()

  constructor(path: string) {
    this.path = path
  }

  private async load(): Promise<Record<string, Credential>> {
    try {
      return JSON.parse(await readFile(this.path, 'utf8'))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
      throw new Error(`${this.path} is not readable`, { cause: error })
    }
  }

  // ponytail: keeps order only within one process. Use a file lock if several servers ever run at once.
  private write<T>(change: (all: Record<string, Credential>) => Promise<T>): Promise<T> {
    const next = this.last
      .catch(() => {})
      .then(async () => {
        const all = await this.load()
        const result = await change(all)
        await mkdir(dirname(this.path), { recursive: true, mode: 0o700 })
        const temp = `${this.path}.${randomUUID()}.tmp`
        await writeFile(temp, JSON.stringify(all, null, 2), { mode: 0o600 })
        await chmod(temp, 0o600)
        await rename(temp, this.path)
        return result
      })
    this.last = next
    return next
  }

  read = async (id: string) => (await this.load())[id]
  list = async () => Object.entries(await this.load()).map(([providerId, { type }]) => ({ providerId, type }))
  modify = (id: string, change: (current: Credential | undefined) => Promise<Credential | undefined>) =>
    this.write(async (all) => {
      const next = await change(all[id])
      if (next) all[id] = next
      return all[id]
    })
  delete = (id: string) => this.write(async (all) => void delete all[id])
}

/** A unique number per installation, required by OpenAI. It is created at the first login. */
function deviceId(path: string) {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    const id = randomUUID()
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    writeFileSync(path, id, { mode: 0o600 })
    return id
  }
}

export function createAi(credentialsPath: string, claude = 'claude', codex = 'codex'): Ai {
  const credentials = new FileCredentials(credentialsPath)
  const models = createModels({
    credentials,
    // Only keys entered in the app are used, so that a key in the shell is never charged by surprise.
    authContext: { env: async () => undefined, fileExists: async () => false },
    identity: { userAgent: { custom: 'chatdraw' }, attribution: null },
  })
  const anthropic = anthropicProvider()
  const openai = openaiProvider()
  for (const provider of [anthropic, openai, googleProvider(), { ...xaiProvider(), name: 'xAI (Grok)' }, openrouterProvider()]) models.setProvider(provider)
  models.setProvider(
    claudeCodeProvider(
      anthropic.getModels().filter((m) => offered['claude-code'].includes(m.id)),
      claude,
    ),
  )
  const link = new CodexLink(codex)
  models.setProvider(
    codexProvider(
      openai.getModels().filter((m) => offered.codex.includes(m.id)),
      link,
    ),
  )

  const loggingIn: Ai['loggingIn'] = new Map()
  async function login(id: string) {
    // The login window was closed and the button pressed again. The return address uses the same port, so end the earlier login first.
    const before = loggingIn.get(id)
    before?.stop.abort()
    await before?.done.catch(() => {})
    const stop = new AbortController()
    const url = Promise.withResolvers<string>()
    const done = models.login(
      id,
      'oauth',
      {
        signal: AbortSignal.any([stop.signal, AbortSignal.timeout(LOGIN_MS)]),
        notify: (event) => event.type === 'auth_url' && url.resolve(event.url),
        // Pasting the address by hand is not offered, so it just waits for the browser to return.
        prompt: ({ signal }) => new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new Error('Login cancelled')), { once: true })),
      },
      { agentName: 'chatdraw', getDeviceId: () => deviceId(join(dirname(credentialsPath), 'device-id')) },
    )
    loggingIn.set(id, { stop, done })
    done.catch(url.reject)
    return url.promise
  }
  return { models, credentials, offered, codex: link, commands: { 'claude-code': claude, codex }, login, loggingIn }
}

/** Models to show when the list could not be fetched */
const CHATGPT_MODELS = offered.codex

async function chatgptModels({ models }: Ai): Promise<string[]> {
  try {
    const key = (await models.getAuth('openai'))?.auth.apiKey
    const response = await fetch('https://api.openai.com/v1/models', { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5000) })
    const { models: listed } = (await response.json()) as { models: { slug: string; visibility: string }[] }
    const usable = listed.filter((m) => m.visibility === 'list' && models.getModel('openai', m.slug)).map((m) => m.slug)
    return usable.length ? usable : CHATGPT_MODELS
  } catch {
    return CHATGPT_MODELS
  }
}

export async function aiStatus(ai: Ai): Promise<AiStatus> {
  const { models, offered } = ai
  const providers = await Promise.all(
    Object.keys(offered).map(async (id) => {
      const auth = await models.checkAuth(id)
      return {
        id,
        name: models.getProvider(id)?.name ?? id,
        connected: !auth ? undefined : apps[id] ? ('app' as const) : auth.type === 'oauth' ? ('login' as const) : ('key' as const),
        ...(apps[id] && { app: apps[id] }),
        ...(logins[id] && { login: logins[id] }),
        ...(id === 'codex' && auth && { ...(ai.codex.via && { via: ai.codex.via }), refused: ai.codex.refused }),
      }
    }),
  )
  const chatgpt = providers.some((p) => p.id === 'openai' && p.connected === 'login')
  ai.chatgpt = chatgpt ? await chatgptModels(ai) : undefined
  return {
    providers,
    models: providers
      .filter((p) => p.connected)
      .flatMap((p) =>
        ((p.id === 'openai' && ai.chatgpt) || offered[p.id]!).flatMap((id) => {
          const model = models.getModel(p.id, id)
          if (!model) return []
          const levels = getSupportedThinkingLevels(model)
          return [{ id: `${p.id}/${id}`, name: model.name, provider: p.id, efforts: efforts.filter((e) => levels.includes(e)) }]
        }),
      ),
  }
}

/** Of the models on offer, returns only those with a key. */
export async function findModel(ai: Ai, id: string) {
  const { models, offered } = ai
  const [provider = '', ...rest] = id.split('/')
  const name = rest.join('/')
  const auth = Object.hasOwn(offered, provider) && (await models.checkAuth(provider))
  if (!auth) return
  const usable = provider === 'openai' && auth.type === 'oauth' ? (ai.chatgpt ??= await chatgptModels(ai)) : offered[provider]!
  if (!usable.includes(name)) return
  return models.getModel(provider, name)
}
