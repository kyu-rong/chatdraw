/** How a person looks. Any mix works, and every action can be drawn with it. */
export interface Look {
  skin: string
  hair: string
  /** Color of the hair or the headscarf */
  dye: string
  top: string
  shirt: string
  /** Second color of the top: stripes, sleeves of a vest, the shirt inside a cardigan */
  second?: string
  bottom?: 'pants' | 'skirt' | 'maxi' | 'shorts'
  pants?: string
  specs?: boolean
  beard?: boolean
}

/** Ready-made looks */
export const looks: Look[]

/**
 * What people can do. `en`, `ko` and `zh` are the captions. `people` names everyone in the picture, the main person first:
 * 'teach' has a 'teacher' and a 'student'. Someone alone is the 'person'.
 */
export function actions(): { name: string; en: string; ko: string; zh: string; people: string[] }[]

export type Topic = 'often' | 'talk' | 'office' | 'service' | 'daily' | 'health' | 'play' | 'jobs'
/** The names of the actions by topic, for choosing by hand. `often` repeats a few from the others. */
export const topics: Record<Topic, string[]>

/**
 * Draws an action as SVG. `people` gives looks by name, such as { teacher: ann, student: bob }.
 * Everyone else gets a ready-made look, always the same one in the same picture.
 * A scene keeps the clothes that it needs, such as the helmet of a firefighter.
 */
export function draw(name: string, people?: Record<string, Look>): string
