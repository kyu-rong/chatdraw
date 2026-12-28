import { SKIN } from './pen.mjs'
// ponytail: module state, since scenes call person() and prop.grip() directly. Pass the cast along if two drawings are ever made at once.
let cast = () => ({}),
  skin = SKIN
/** Who plays the person standing at a spot. It overrides the skin, hair and glasses of a scene. */
export const setCast = (f) => {
  cast = f
}
export const castAt = (at) => cast(at)
/** The skin of the person drawn last, for the hands that a prop draws */
export const lastSkin = () => skin
export const setSkin = (c) => {
  skin = c
}
