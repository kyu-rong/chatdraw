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

/** What people can do. `ko` is the caption in Korean. */
export function actions(): { name: string; ko: string }[]

/**
 * Draws an action as SVG. Without `people`, the ready-made looks take turns.
 * A scene keeps the clothes that it needs, such as the helmet of a firefighter.
 */
export function draw(name: string, people?: Look[]): string
