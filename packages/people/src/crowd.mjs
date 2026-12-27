import { skins, dyes as D, DENIM, NAVY } from './figure.mjs'
import { hues as h } from './wardrobe.mjs'
// The nine looks that take turns in the scenes
export const crowd = [
  { skin: skins[1], hair: 'fringe', dye: D.black, specs: true, top: 'shirt', shirt: h.sky, pants: h.charcoal },
  { skin: skins[4], hair: 'curly', dye: D.black, top: 'stripe', shirt: h.white, second: h.navy, pants: h.khaki },
  { skin: skins[0], hair: 'wavy', dye: D.red, top: 'cardigan', shirt: h.forest, second: h.cream, pants: DENIM },
  { skin: skins[3], hair: 'bun', dye: D.black, top: 'turtle', shirt: h.mustard, pants: NAVY },
  { skin: skins[2], hair: 'pomp', dye: D.brown, beard: true, top: 'hoodie', shirt: h.gray, pants: DENIM },
  { skin: skins[3], hair: 'hijab', dye: h.sage, top: 'sweater', shirt: h.cream, bottom: 'maxi', pants: h.brown },
  { skin: skins[5], hair: 'braids', dye: D.black, top: 'overalls', shirt: h.coral, second: NAVY },
  { skin: skins[0], hair: 'messy', dye: D.blond, top: 'vest', shirt: h.olive, second: h.cream, pants: h.brown },
  { skin: skins[1], hair: 'bangs', dye: D.brown, top: 'tee', shirt: h.lilac, bottom: 'skirt', pants: h.charcoal },
]
