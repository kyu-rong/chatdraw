// The nine looks that take turns in the scenes
import { clothes, hairColors, skins } from '@chatdraw/colors'
import type { Look } from './look.ts'

export const crowd: Look[] = [
  { skin: skins.light, hair: 'fringe', dye: hairColors.black, specs: true, top: 'shirt', shirt: clothes.sky, pants: clothes.charcoal },
  { skin: skins.brown, hair: 'curly', dye: hairColors.black, top: 'stripe', shirt: clothes.white, second: clothes.navy, pants: clothes.khaki },
  { skin: skins.pale, hair: 'wavy', dye: hairColors.red, top: 'cardigan', shirt: clothes.forest, second: clothes.cream, pants: clothes.denim },
  { skin: skins.bronze, hair: 'bun', dye: hairColors.black, top: 'turtle', shirt: clothes.mustard, pants: clothes.navy },
  { skin: skins.tan, hair: 'pomp', dye: hairColors.brown, beard: true, top: 'hoodie', shirt: clothes.gray, pants: clothes.denim },
  { skin: skins.bronze, hair: 'hijab', dye: clothes.sage, top: 'sweater', shirt: clothes.cream, bottom: 'maxi', pants: clothes.brown },
  { skin: skins.deep, hair: 'braids', dye: hairColors.black, top: 'overalls', shirt: clothes.coral, second: clothes.navy, pants: clothes.navy },
  { skin: skins.pale, hair: 'messy', dye: hairColors.blond, top: 'vest', shirt: clothes.olive, second: clothes.cream, pants: clothes.brown },
  { skin: skins.light, hair: 'bangs', dye: hairColors.brown, top: 'tee', shirt: clothes.lilac, bottom: 'skirt', pants: clothes.charcoal },
]
