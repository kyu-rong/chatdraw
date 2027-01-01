import { z } from 'zod'
import { lookSchema } from '../model/model.ts'

/** Every object in JavaScript already has something under names such as constructor, and a box with that id would be mistaken for it. */
export const id = z
  .string()
  .regex(/^[\w-]{1,64}$/)
  .refine((v) => !(v in Object.prototype), 'reserved id, use another one')
export const label = z.string().trim().min(1).max(80)
export const note = z.string().trim().min(1).max(80)
/** The AI may give just a name. The server turns it into an id before running the command, so the diagram only ever holds ids. */
export const icon = z.string().trim().min(1).max(120)
export const coord = z.number().finite().min(-1e6).max(1e6)
export const size = z.number().finite().min(8).max(20000)

export const { stroke, fill, weight, line, rough, corners, opacity, size: fontSize, heads } = lookSchema.partial().shape
const colors = 'blue, green, yellow or red, which follow the theme. Write a hex color only when the user names that exact color'
export const shapeLook = {
  stroke: stroke.describe(`Color of the border or the text: ${colors}`),
  fill: fill.describe(`Pale background that tells kinds of boxes apart: ${colors}. none is see-through`),
  weight,
  line,
  rough,
  corners,
  opacity,
}

type Nullable<T extends z.ZodRawShape> = { [K in keyof T]: z.ZodNullable<T[K]> }
export const nullable = <T extends z.ZodRawShape>(fields: T) => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, (v as z.ZodType).nullable()])) as unknown as Nullable<T>
