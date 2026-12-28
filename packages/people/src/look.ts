import type { HairName } from './clothes/hair.ts'
import type { TopName } from './clothes/tops.ts'

/** How a person looks. Any mix works, and every action can be drawn with it. */
export interface Look {
  skin: string
  hair: HairName
  /** Color of the hair or the headscarf */
  dye: string
  top: TopName
  shirt: string
  /** Second color of the top: stripes, sleeves of a vest, the shirt inside a cardigan */
  second?: string
  bottom?: 'pants' | 'skirt' | 'maxi' | 'shorts'
  pants?: string
  specs?: boolean
  beard?: boolean
}
