import { palette as p } from './palette.mjs'
/**
 * What is being drawn. Read a name as "the color of ...": the same thing has the same color in every scene.
 * A color that is only a color, such as a red ball, comes from `palette`.
 */
export const colors = {
  /** The line around everything */
  outline: p.black,

  // Materials
  wood: p.brown200,
  lightWood: p.brown100,
  darkWood: p.brown400,
  metal: p.gray200,
  metalShadow: p.gray400,
  /** Tires, handles and machines */
  darkPlastic: p.gray600,
  /** Boxes and parcels */
  cardboard: p.yellow100,
  /** Trophies, stars, coins, badges and door knobs */
  gold: p.yellow100,
  glass: p.sky100,

  // Things
  /** Sheets, boards, screens and speech bubbles */
  paper: p.white,
  printedText: p.gray500,
  litScreen: p.sky200,
  /** Lamps, bulbs and the moon */
  light: p.yellow100,
  chairSeat: p.green200,
  door: p.sand100,
  /** Signs that show the way */
  sign: p.green500,
  helmet: p.yellow200,

  // Nature
  water: p.blue200,
  waterEdge: p.blue500,
  snow: p.blue50,
  grass: p.green200,
  /** Flames and heat */
  fire: p.red400,

  // Meaning
  heart: p.red300,
  /** Pain, mistakes and warnings */
  danger: p.red300,
  success: p.green300,
}
export const skins = { pale: p.skin100, light: p.skin200, tan: p.skin300, bronze: p.skin400, brown: p.skin500, deep: p.skin600 }
export const hairColors = { black: p.black, brown: p.brown500, darkBrown: p.brown600, blond: p.yellow200, red: p.red500, gray: p.gray200 }
export const clothes = {
  white: p.white,
  cream: p.sand100,
  gray: p.gray200,
  charcoal: p.gray600,
  navy: p.blue600,
  /** Suits and uniforms */
  suit: p.blue700,
  denim: p.blue300,
  sky: p.blue100,
  blue: p.blue400,
  mint: p.green100,
  sage: p.green200,
  forest: p.green500,
  butter: p.yellow100,
  mustard: p.yellow300,
  peach: p.red100,
  coral: p.red300,
  orange: p.orange300,
  teal: p.teal200,
  lilac: p.purple100,
  brown: p.brown300,
  olive: p.green400,
  khaki: p.sand300,
}
