import { palette as p } from './palette.mjs'
/**
 * What is being drawn. Read a name as "the color of ...": the same thing has the same color in every scene.
 * A color that is only a color, such as a red ball, comes from `palette`.
 */
export const colors = {
  /** The line around everything */
  outline: p.black,

  // Materials
  wood: p.brown[200],
  lightWood: p.brown[100],
  darkWood: p.brown[400],
  metal: p.gray[200],
  metalShadow: p.gray[400],
  /** Tires, handles and machines */
  darkPlastic: p.gray[600],
  /** Boxes and parcels */
  cardboard: p.yellow[100],
  /** Trophies, stars, coins, badges and door knobs */
  gold: p.yellow[100],
  glass: p.sky[100],

  // Things
  /** Sheets, boards, screens and speech bubbles */
  paper: p.white,
  printedText: p.gray[500],
  litScreen: p.sky[200],
  /** Lamps, bulbs and the moon */
  light: p.yellow[100],
  chairSeat: p.green[200],
  door: p.sand[100],
  /** Signs that show the way */
  sign: p.green[500],
  helmet: p.yellow[200],

  // Nature
  water: p.blue[200],
  waterEdge: p.blue[500],
  snow: p.blue[50],
  grass: p.green[200],
  /** Flames and heat */
  fire: p.red[400],

  // Meaning
  heart: p.red[300],
  /** Pain, mistakes and warnings */
  danger: p.red[300],
  success: p.green[300],
}
export const skins = { pale: p.skin[100], light: p.skin[200], tan: p.skin[300], bronze: p.skin[400], brown: p.skin[500], deep: p.skin[600] }
export const hairColors = { black: p.black, brown: p.brown[500], darkBrown: p.brown[600], blond: p.yellow[200], red: p.red[500], gray: p.gray[200] }
export const clothes = {
  white: p.white,
  cream: p.sand[100],
  gray: p.gray[200],
  charcoal: p.gray[600],
  navy: p.blue[600],
  /** Suits and uniforms */
  suit: p.blue[700],
  denim: p.blue[300],
  sky: p.blue[100],
  blue: p.blue[400],
  mint: p.green[100],
  sage: p.green[200],
  forest: p.green[500],
  butter: p.yellow[100],
  mustard: p.yellow[300],
  peach: p.red[100],
  coral: p.red[300],
  orange: p.orange[300],
  teal: p.teal[200],
  lilac: p.purple[100],
  brown: p.brown[300],
  olive: p.green[400],
  khaki: p.sand[300],
}
