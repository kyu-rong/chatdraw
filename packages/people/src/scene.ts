import type { Actor } from './body/person.ts'
import type { Look } from './look.ts'

/** What someone can do, drawn with one person or several */
interface SceneOf<Role extends string> {
  name: string
  en: string
  ko: string
  zh: string
  /** Everyone in it, the main person first. Without it there is one, the `person`. */
  people?: Role[]
  /** How someone looks unless a drawing gives another look. Only what the action needs, such as the scrubs of a nurse, belongs in the `must` of a pose. */
  looks?: { [Who in NoInfer<Role>]?: Partial<Look> }
  /** The part of the drawing that shows */
  box?: [x: number, y: number, width: number, height: number]
  /** Gets everyone by the name in `people` */
  draw: (people: Record<NoInfer<Role>, Actor>) => string
}
export type Scene = Required<SceneOf<string>>

/** Fills in what a scene leaves out, and checks the names of its people */
export const scene = <Role extends string = 'person'>({ people, looks = {}, box = [-80, 0, 160, 222], ...rest }: SceneOf<Role>): Scene => ({ ...rest, people: people ?? ['person'], looks, box })
