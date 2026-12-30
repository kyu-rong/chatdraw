import logos from '@iconify-json/logos/icons.json' with { type: 'json' }
import lucide from '@iconify-json/lucide/icons.json' with { type: 'json' }
import type { IconSource } from './index.ts'

interface IconData {
  body: string
  width?: number
  height?: number
  left?: number
  top?: number
}
interface IconSet {
  prefix: string
  icons: Record<string, IconData>
  width?: number
  height?: number
}

const INK = '#1c1c1c'
const round = (n: number) => Math.round(n * 100) / 100

/** Everyday words that are also the name of a product. The word means the thing, so its logo is found as "terminal logo". */
const EVERYDAY = new Set(
  'ampersand atom blender bluetooth bolt brackets broccoli compass component copyleft drone eclipse eraser grape loader moon origami panda section signal square terminal wifi x'.split(' '),
)
/** Products that people call by a shorter name than their logo has */
const SHORT: Record<string, string> = { biomejs: 'biome', 'mistral-ai': 'mistral', nestjs: 'nest', rollupjs: 'rollup', vuetifyjs: 'vuetify' }

function namesOf(logo: string) {
  const name = logo.replace(/-icon$/, '')
  return EVERYDAY.has(name) ? { name: `${name}-logo` } : { name, ...(SHORT[name] && { short: SHORT[name] }) }
}

/** The space around a logo, as a part of its longer side. A square one gets some, as the general icons have, so that a long one does not look smaller beside it. */
const roomAround = (w: number, h: number) => Math.max(0, 1 / (0.88 * Math.sqrt(Math.max(w / h, h / w))) - 1)

function source(set: IconSet, rank: number, logos = false): IconSource {
  const sizeOf = (icon: IconData) => ({ w: icon.width ?? set.width ?? 16, h: icon.height ?? set.height ?? 16 })
  const all = Object.entries(set.icons).flatMap(([name, icon]) => {
    const { w, h } = sizeOf(icon)
    // Wide wordmarks are unreadable in a small space, so they are left out. "-icon" says that it is the symbol without the word.
    return w / h > 1.5 && !name.endsWith('-icon') ? [] : [{ id: `${set.prefix}:${name}`, ...(logos ? namesOf(name) : { name }) }]
  })
  return {
    rank,
    list: () => all,
    svg(id) {
      const [prefix, name = ''] = id.split(':')
      if (prefix !== set.prefix || !Object.hasOwn(set.icons, name)) return
      const icon = set.icons[name]!
      const { w, h } = sizeOf(icon)
      const side = Math.max(w, h) * (1 + roomAround(w, h))
      const [width, height] = logos ? [side, side] : [w, h]
      const [x, y] = [(icon.left ?? 0) - (width - w) / 2, (icon.top ?? 0) - (height - h) / 2]
      return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${round(width)}" height="${round(height)}" viewBox="${round(x)} ${round(y)} ${round(width)} ${round(height)}">${icon.body.replaceAll('currentColor', INK)}</svg>`
    },
  }
}

/** logos: product logos in their original colors. lucide: general concepts in a single color. */
export const iconify = [source(logos as IconSet, 1, true), source(lucide as IconSet, 0)]
