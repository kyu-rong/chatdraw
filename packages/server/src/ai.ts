import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { createModels, getSupportedThinkingLevels, type Credential, type CredentialStore, type Models } from '@earendil-works/pi-ai'
import { anthropicProvider } from '@earendil-works/pi-ai/providers/anthropic'
import { googleProvider } from '@earendil-works/pi-ai/providers/google'
import { openaiProvider } from '@earendil-works/pi-ai/providers/openai'
import { openrouterProvider } from '@earendil-works/pi-ai/providers/openrouter'
import { efforts, type AiStatus } from '@any-draw/core'
import { claudeCodeProvider } from './claude-code.ts'

export interface Ai {
  models: Models
  credentials: CredentialStore
  /** 화면에 보여 줄 모델. 회사마다 첫 번째가 기본값이다. */
  offered: Record<string, string[]>
  /** ChatGPT로 로그인한 계정이 쓸 수 있는 모델. 요금제마다 달라서 OpenAI에 물어본 결과를 둔다. */
  chatgpt?: string[]
  /** 제공사의 로그인을 시작하고 브라우저에서 열 주소를 돌려준다. done은 로그인이 끝나면 완료된다. */
  login(provider: string): Promise<string>
  loggingIn: Map<string, { stop: AbortController; done: Promise<unknown> }>
}

const offered = {
  'claude-code': ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-fable-5-2', 'claude-haiku-5-5'],
  openai: ['gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-6.1-terra'],
  google: ['gemini-4-hydrogen', 'gemini-4-argon', 'gemini-3.8-flash'],
  openrouter: ['anthropic/claude-sonnet-5.6', 'openai/gpt-6.2-sol', 'google/gemini-4-hydrogen'],
  anthropic: ['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-haiku-5-5'],
}

/**
 * 브라우저 로그인을 제공하는 회사와 버튼에 적을 이름. 회사가 다른 앱의 로그인을 허용하는 곳만 넣는다.
 * pi에는 Claude 로그인도 있지만 Anthropic이 다른 제품에 허용하지 않으므로, Claude 구독은 Claude Code를 거친다.
 */
export const logins: Record<string, string> = { openai: 'ChatGPT', openrouter: 'OpenRouter' }
const LOGIN_MS = 5 * 60_000

/** 키를 이 컴퓨터의 파일에만 저장한다. 파일은 본인만 읽을 수 있다. */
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

  // ponytail: 한 프로세스 안에서만 순서를 지킨다. 여러 서버를 동시에 띄우게 되면 파일 잠금을 쓴다.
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

/** OpenAI가 요구하는 설치별 고유 번호. 처음 로그인할 때 만든다. */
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

export function createAi(credentialsPath: string, claude?: string): Ai {
  const credentials = new FileCredentials(credentialsPath)
  const models = createModels({
    credentials,
    // 셸에 있던 키로 요금이 나가지 않도록, 사용자가 화면에서 직접 넣은 키만 쓴다.
    authContext: { env: async () => undefined, fileExists: async () => false },
    identity: { userAgent: { custom: 'any-draw' }, attribution: null },
  })
  const anthropic = anthropicProvider()
  for (const provider of [anthropic, openaiProvider(), googleProvider(), openrouterProvider()]) models.setProvider(provider)
  models.setProvider(
    claudeCodeProvider(
      anthropic.getModels().filter((m) => offered['claude-code'].includes(m.id)),
      claude,
    ),
  )

  const loggingIn: Ai['loggingIn'] = new Map()
  async function login(id: string) {
    // 로그인 창을 닫고 다시 누른 경우. 돌아올 주소의 포트가 같으므로 앞의 것을 먼저 끝낸다.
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
        // 주소를 직접 붙여 넣는 방법은 제공하지 않으므로, 브라우저가 돌아올 때까지 기다리기만 한다.
        prompt: ({ signal }) => new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new Error('Login cancelled')), { once: true })),
      },
      { agentName: 'any-draw', getDeviceId: () => deviceId(join(dirname(credentialsPath), 'device-id')) },
    )
    loggingIn.set(id, { stop, done })
    done.catch(url.reject)
    return url.promise
  }
  return { models, credentials, offered, login, loggingIn }
}

/** 목록을 받지 못했을 때 보여 줄 모델 */
const CHATGPT_MODELS = ['gpt-6-sol', 'gpt-6-astra', 'gpt-6-luna']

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
        connected: !auth ? undefined : id === 'claude-code' ? ('app' as const) : auth.type === 'oauth' ? ('login' as const) : ('key' as const),
        ...(logins[id] && { login: logins[id] }),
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

/** 화면에 내놓은 모델 가운데 키가 있는 것만 돌려준다. */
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
