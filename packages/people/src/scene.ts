import type { Look } from './look.ts'

/** What someone can do, drawn with one person or several */
export interface Scene {
  name: string
  en: string
  ko: string
  zh: string
  /** Everyone in it, the main person first. Each pose says `who` it is. A scene with one person leaves it out. */
  people?: string[]
  /** How someone looks unless a drawing gives another look. Only what the action needs, such as the scrubs of a nurse, belongs in the `must` of a pose. */
  looks?: Record<string, Partial<Look>>
  /** The part of the drawing that shows */
  box?: [x: number, y: number, width: number, height: number]
  draw: () => string
}
