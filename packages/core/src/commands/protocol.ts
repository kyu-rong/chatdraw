import { z } from 'zod'
import { langs } from '../model/locale.ts'
import { linkSchema, lookSchema, shapes, type Actor, type Doc } from '../model/model.ts'
import { commandSchema, labelAtSchema, routeSchema, type Command, type CommandName } from './commands.ts'
import type { Change } from './session.ts'

/** AI가 답하기 전에 생각하는 정도. 모델마다 고를 수 있는 단계가 다르다. */
export const efforts = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export type Effort = (typeof efforts)[number]

export const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('submit'), txId: z.string().max(64), commands: z.array(commandSchema).min(1).max(2000) }),
  z.object({ type: z.literal('chat'), text: z.string().trim().min(1).max(4000), model: z.string().max(200), effort: z.enum(efforts).default('low'), selected: z.string().max(64).optional() }),
  z.object({ type: z.literal('chat_stop') }),
  z.object({ type: z.literal('chat_reset') }),
  z.object({ type: z.literal('undo') }),
  z.object({ type: z.literal('redo') }),
  z.object({ type: z.literal('cursor'), x: z.number().finite(), y: z.number().finite() }),
])

export type ToolState = 'running' | 'done' | 'failed' | 'stopped'

/** AI가 그림에 한 일 한 가지. id는 화면에서 그 자리를 찾아갈 때 쓴다. */
export interface DrawStep {
  type: CommandName
  id: string
  text: string
}

export type ChatItem =
  | { role: 'user' | 'assistant'; text: string }
  | { role: 'tool'; name: string; state: ToolState; detail?: string; steps?: DrawStep[] }
  | { role: 'error'; code: 'key' | 'rejected' | 'limit' | 'provider'; text?: string }

/** GET /api/ai의 응답. 키와 로그인 정보는 절대 돌려주지 않는다. */
export interface AiStatus {
  /** app은 이 컴퓨터에 설치된 프로그램의 로그인이다. login은 브라우저 로그인을 제공하는 서비스의 이름이다. */
  providers: { id: string; name: string; connected?: 'app' | 'login' | 'key'; login?: string }[]
  models: { id: string; name: string; provider: string; efforts: Effort[] }[]
}

/** GET /api/diagrams의 한 줄. words는 그림 속 글자로 찾을 때 쓴다. */
export interface DiagramInfo {
  id: string
  title: string
  updated: number
  words: string[]
}
/** GET /api/diagrams/<id>/versions의 한 줄. why는 보관한 까닭이다. */
export interface VersionInfo {
  at: number
  why: 'pause' | 'ai' | 'restore' | 'named'
  name?: string
}

export type ClientMessage =
  | { type: 'chat'; text: string; model: string; effort: Effort; selected?: string }
  | { type: 'chat_stop' }
  | { type: 'chat_reset' }
  | { type: 'submit'; txId: string; commands: Command[] }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'cursor'; x: number; y: number }

export type ServerMessage =
  | { type: 'welcome'; self: Actor; doc: Doc; seq: number }
  | ({ type: 'change' } & Change)
  | { type: 'reject'; txId: string; message: string }
  | { type: 'cursor'; actor: Actor; x: number; y: number }
  | { type: 'leave'; actor: Actor }
  /** from번째부터 끝까지를 items로 바꾼다. */
  | { type: 'chat'; from: number; items: ChatItem[]; busy: boolean }

const id = z.string().regex(/^[\w-]{1,64}$/)
const flag = z.boolean().optional()
const look = lookSchema.partial().shape
const length = z.number().positive().optional()

/** 파일은 사람이 고치거나 Git 병합으로 깨질 수 있으므로 읽을 때 검증한다. */
export const docSchema: z.ZodType<Doc, unknown> = z
  .object({
    meta: z.object({ title: z.string(), template: z.string(), theme: z.string(), lang: z.enum(langs).default('en'), chosen: flag, down: flag }),
    nodes: z.record(
      id,
      z.object({
        id,
        label: z.string(),
        note: z.string().optional(),
        columns: z.array(z.string()).optional(),
        group: id.optional(),
        x: z.number(),
        y: z.number(),
        w: length,
        h: length,
        shape: z.enum(shapes).optional(),
        angle: z.number().optional(),
        z: z.number().optional(),
        link: linkSchema.optional(),
        ...look,
        zone: z.string().optional(),
        set: z.enum(['top', 'bottom']).optional(),
        in: z.array(id).optional(),
        icon: z.string().optional(),
        emphasis: flag,
        pinned: flag,
      }),
    ),
    edges: z.record(
      id,
      z.object({
        id,
        from: id,
        to: id,
        label: z.string().optional(),
        dashed: flag,
        emphasis: flag,
        step: z.number().optional(),
        route: routeSchema.optional(),
        labelAt: labelAtSchema.optional(),
        ...look,
      }),
    ),
    groups: z
      .record(id, z.object({ id, label: z.string(), note: z.string().optional(), icon: z.string().optional(), parent: id.optional(), template: z.string().optional(), down: flag, folded: flag }))
      .default({}),
    zones: z.record(id, z.object({ id, title: z.string().optional(), x: z.number().optional(), y: z.number().optional(), w: length, h: length, hidden: flag, ...look })).default({}),
  })
  .refine((d) => Object.values(d.edges).every((e) => d.nodes[e.from] && d.nodes[e.to]), 'edge points to a missing node')
  .refine((d) => Object.values(d.nodes).every((n) => !n.group || d.groups[n.group]), 'box points to a missing group')
  .refine((d) => {
    for (let { parent } of Object.values(d.groups)) for (let depth = 0; parent; parent = d.groups[parent]!.parent) if (!d.groups[parent] || ++depth > 50) return false
    return true
  }, 'group nesting is broken')
