import { z } from 'zod'
import type { Box } from '../geometry/geometry.ts'
import { langs } from '../model/locale.ts'
import { isEnd, linkSchema, lookSchema, scales, shapes, type Actor, type Doc } from '../model/model.ts'
import { commandSchema, type Command, type CommandName } from './commands.ts'
import { labelAtSchema, routeSchema, sidesSchema } from './edges.ts'
import type { Change } from './session.ts'

/** How much the AI thinks before answering. The available levels differ by model. */
export const efforts = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export type Effort = (typeof efforts)[number]

/** The most pictures in one message, and the length of each as a data URL. The browser makes them smaller before sending. */
export const MAX_IMAGES = 4
export const MAX_IMAGE_LENGTH = 2_000_000
const imageSchema = z
  .string()
  .max(MAX_IMAGE_LENGTH)
  .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/)

export const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('submit'), txId: z.string().max(64), commands: z.array(commandSchema).min(1).max(2000) }),
  z.object({
    type: z.literal('chat'),
    text: z.string().trim().min(1).max(4000),
    model: z.string().max(200),
    effort: z.enum(efforts).default('low'),
    selected: z.string().max(64).optional(),
    images: z.array(imageSchema).max(MAX_IMAGES).optional(),
    retry: z.boolean().optional(),
  }),
  z.object({ type: z.literal('chat_stop') }),
  z.object({ type: z.literal('chat_reset') }),
  z.object({ type: z.literal('undo') }),
  z.object({ type: z.literal('redo') }),
  z.object({ type: z.literal('cursor'), x: z.number().finite(), y: z.number().finite() }),
])

export type ToolState = 'running' | 'done' | 'failed' | 'stopped'

/** One thing the AI did to the diagram. The id is used to find it on the canvas. */
export interface DrawStep {
  type: CommandName
  id: string
  text: string
}

/** A web page the AI read. The title comes from the page, so show it only as plain text. */
export interface Page {
  url: string
  title: string
}

/** Something the AI has to know before it can draw. A click sends the label as the next message. */
export interface Question {
  text: string
  options: { label: string; note?: string | undefined }[]
}

export type ChatItem =
  /** images are data URLs. */
  | { role: 'user'; text: string; images?: string[] }
  /** sources are the pages behind the answer. */
  | { role: 'assistant'; text: string; sources?: Page[] }
  /** frame is the part of the canvas that a drawing in progress will take. */
  | { role: 'tool'; name: string; state: ToolState; detail?: string; steps?: DrawStep[]; frame?: Box; pages?: Page[] }
  | ({ role: 'question' } & Question)
  /** from is the id of the provider that refused. */
  | { role: 'error'; code: 'key' | 'limit' | 'provider'; text?: string; from?: string }

/** The response of GET /api/ai. It never contains keys or login details. */
export interface AiStatus {
  /**
   * app is the command of a program installed on this computer, used through its own login. login is the name of a service that offers browser login.
   * via is the account or gateway that the app is set up to use, and refused means that it turned down the last request.
   */
  providers: { id: string; name: string; connected?: 'app' | 'login' | 'key'; app?: string; login?: string; via?: string; refused?: boolean }[]
  models: { id: string; name: string; provider: string; efforts: Effort[] }[]
}

/** One entry of GET /api/diagrams. words is used to search by the text in a diagram. */
export interface DiagramInfo {
  id: string
  title: string
  updated: number
  words: string[]
}
/** One entry of GET /api/diagrams/<id>/versions. why is the reason it was kept. */
export interface VersionInfo {
  at: number
  why: 'pause' | 'ai' | 'restore' | 'named'
  name?: string
}

export type ClientMessage =
  | { type: 'chat'; text: string; model: string; effort: Effort; selected?: string | undefined; images?: string[] | undefined; retry?: boolean | undefined }
  | { type: 'chat_stop' }
  | { type: 'chat_reset' }
  | { type: 'submit'; txId: string; commands: Command[] }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'cursor'; x: number; y: number }

/** The connection closes with this code when the file was made by a newer chatdraw. */
export const NEWER_FILE = 4001
/** The hosted server closes with this code when the link leads nowhere anymore. */
export const GONE = 4004

export type ServerMessage =
  | { type: 'welcome'; self: Actor; doc: Doc; seq: number }
  | ({ type: 'change' } & Change)
  | { type: 'reject'; txId: string; message: string }
  | { type: 'cursor'; actor: Actor; x: number; y: number }
  | { type: 'leave'; actor: Actor }
  /** From the hosted server: an AI has read the diagram and is about to change it. */
  | { type: 'drawing' }
  /** Replaces everything from index from to the end with items. */
  | { type: 'chat'; from: number; items: ChatItem[]; busy: boolean }

const id = z.string().regex(/^[\w-]{1,64}$/)
const flag = z.boolean().optional()
const look = lookSchema.partial().shape
const length = z.number().positive().optional()

/**
 * The format of a diagram file, as MAJOR.MINOR.PATCH. It has nothing to do with the version of chatdraw. A file without one is 1.0.0.
 * - MAJOR: an older chatdraw cannot read the file right, such as a new value of an existing field. It does not open the file and asks to update.
 * - MINOR: only new fields. An older chatdraw opens the file, and keeps the fields that it does not know when it saves.
 * - PATCH: nothing changes for a reader.
 *
 * 1.1.0: outlines (`around`) and border colors (`stroke`) of groups
 */
export const FORMAT = '1.1.0'
/** The lowest format that says everything in this diagram, so that a file does not look newer than it is. */
export const formatOf = (doc: Doc) => (Object.values(doc.groups).some((g) => g.around || g.stroke) ? '1.1.0' : '1.0.0')

const partsOfFormat = (format: string) => format.split('.').map(Number) as [major: number, minor: number, patch: number]
export const canRead = (format: string) => partsOfFormat(format)[0] <= partsOfFormat(FORMAT)[0]
/** The later one of two formats */
export const laterFormat = (a: string, b: string) => {
  const [x, y] = [partsOfFormat(a), partsOfFormat(b)]
  const at = x.findIndex((n, i) => n !== y[i])
  return at >= 0 && y[at]! > x[at]! ? b : a
}

/** Files can be broken by manual edits or Git merges, so they are validated when read. Fields from a later MINOR format stay in. */
export const docSchema: z.ZodType<Doc, unknown> = z
  .object({
    meta: z.looseObject({
      title: z.string(),
      template: z.string(),
      theme: z.string(),
      lang: z.enum(langs).default('en'),
      chosen: flag,
      down: flag,
      cast: z.record(z.string(), z.number().int().min(1).max(9)).optional(),
    }),
    nodes: z.record(
      id,
      z.looseObject({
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
        people: z.array(z.string()).optional(),
        emphasis: flag,
        scale: z.enum(scales).optional(),
        pinned: flag,
      }),
    ),
    edges: z.record(
      id,
      z.looseObject({
        id,
        from: id,
        to: id,
        label: z.string().optional(),
        dashed: flag,
        emphasis: flag,
        step: z.number().optional(),
        route: routeSchema.optional(),
        sides: sidesSchema.optional(),
        labelAt: labelAtSchema.optional(),
        ...look,
      }),
    ),
    groups: z
      .record(
        id,
        z.looseObject({
          id,
          label: z.string(),
          note: z.string().optional(),
          icon: z.string().optional(),
          parent: id.optional(),
          template: z.string().optional(),
          down: flag,
          folded: flag,
          emphasis: flag,
          fill: z.string().optional(),
          stroke: look.stroke,
          line: look.line,
          box: z.object({ x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive() }).optional(),
          around: z.array(id).min(1).optional(),
        }),
      )
      .default({}),
    zones: z.record(id, z.looseObject({ id, title: z.string().optional(), x: z.number().optional(), y: z.number().optional(), w: length, h: length, hidden: flag, ...look })).default({}),
  })
  .refine((d) => Object.values(d.edges).every((e) => isEnd(d, e.from) && isEnd(d, e.to)), 'edge points to something missing')
  .refine((d) => Object.values(d.nodes).every((n) => !n.group || d.groups[n.group]), 'box points to a missing group')
  .refine((d) => {
    for (let { parent } of Object.values(d.groups)) for (let depth = 0; parent; parent = d.groups[parent]!.parent) if (!d.groups[parent] || ++depth > 50) return false
    return true
  }, 'group nesting is broken')
