import { randomUUID } from 'node:crypto'
import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { createModels, type Credential, type CredentialStore, type Models } from '@earendil-works/pi-ai'
import { anthropicProvider } from '@earendil-works/pi-ai/providers/anthropic'
import { googleProvider } from '@earendil-works/pi-ai/providers/google'
import { openaiProvider } from '@earendil-works/pi-ai/providers/openai'
import { openrouterProvider } from '@earendil-works/pi-ai/providers/openrouter'
import type { AiStatus } from '@any-draw/core'

export interface Ai {
  models: Models
  credentials: CredentialStore
  /** 화면에 보여 줄 모델. 회사마다 첫 번째가 기본값이다. */
  offered: Record<string, string[]>
}

const offered = {
  anthropic: ['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-haiku-5-5'],
  openai: ['gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-6.1-terra'],
  google: ['gemini-4-hydrogen', 'gemini-4-argon', 'gemini-3.8-flash'],
  openrouter: ['anthropic/claude-sonnet-5.6', 'openai/gpt-6.2-sol', 'google/gemini-4-hydrogen'],
}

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
    const next = this.last.catch(() => {}).then(async () => {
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

export function createAi(credentialsPath: string): Ai {
  const credentials = new FileCredentials(credentialsPath)
  const models = createModels({
    credentials,
    // 셸에 있던 키로 요금이 나가지 않도록, 사용자가 화면에서 직접 넣은 키만 쓴다.
    authContext: { env: async () => undefined, fileExists: async () => false },
    identity: { userAgent: { custom: 'any-draw' }, attribution: null },
  })
  for (const provider of [anthropicProvider(), openaiProvider(), googleProvider(), openrouterProvider()]) models.setProvider(provider)
  return { models, credentials, offered }
}

export async function aiStatus({ models, offered }: Ai): Promise<AiStatus> {
  const providers = await Promise.all(
    Object.keys(offered).map(async (id) => ({ id, name: models.getProvider(id)?.name ?? id, connected: Boolean(await models.checkAuth(id)) })),
  )
  return {
    providers,
    models: providers
      .filter((p) => p.connected)
      .flatMap((p) => offered[p.id]!.flatMap((id) => (models.getModel(p.id, id) ? [{ id: `${p.id}/${id}`, name: models.getModel(p.id, id)!.name, provider: p.name }] : []))),
  }
}

/** 화면에 내놓은 모델 가운데 키가 있는 것만 돌려준다. */
export async function findModel({ models, offered }: Ai, id: string) {
  const [provider = '', ...rest] = id.split('/')
  const name = rest.join('/')
  if (!offered[provider]?.includes(name) || !(await models.checkAuth(provider))) return
  return models.getModel(provider, name)
}
