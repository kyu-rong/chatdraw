import logos from '@iconify-json/logos/icons.json' with { type: 'json' }
import lucide from '@iconify-json/lucide/icons.json' with { type: 'json' }
import simple from '@iconify-json/simple-icons/icons.json' with { type: 'json' }
import type { Icon, IconSource } from './index.ts'
import { WORDS } from './words.ts'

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

/** Logos in color whose name means the thing, so they are found as "terminal logo". */
const EVERYDAY = new Set(
  'ampersand atom baseline blender bluetooth bolt box brackets broccoli compass component compose copyleft craft drone eclipse eraser grape loader moon origami panda play relay section signal square terminal torus wifi x'.split(
    ' ',
  ),
)

/** Short names that are also a word, but nearly always mean the product */
const KNOWN = new Set(['biome', 'mistral', 'nest'])

const flat = (name: string) => name.replaceAll('-', '')
/** "fly.io" is "flydotio" in Simple Icons, and "Amazon S3" is "amazons3" there but "aws-s3" in the logos in color. */
const plain = (id: string) =>
  id
    .replace(/-icon$/, '')
    .replace(/dot(?=(js|css|io|com|ai|dev|org|sh)$)/, '')
    .replace(/^amazon(?=.)/, 'aws')
/** The name without what people leave out: "tailwindcss" is "tailwind" and "googlebigquery" is "bigquery". */
const shortOf = (name: string) => name.replace(/^(apache|google)-?(?=.)|(-?(js|css)|-ai)$/g, '')

/** The space around a logo, as a part of its longer side. A square one gets some, as the general icons have, so that a long one does not look smaller beside it. */
const roomAround = (w: number, h: number) => Math.max(0, 1 / (0.88 * Math.sqrt(Math.max(w / h, h / w))) - 1)

/** `taken` has the names that are found before this set. Without it, the icons are not logos. */
function source(set: IconSet, rank: number, taken?: Set<string>, fallback = false): IconSource {
  const sizeOf = (icon: IconData) => ({ w: icon.width ?? set.width ?? 16, h: icon.height ?? set.height ?? 16 })
  const all = Object.entries(set.icons).flatMap(([id, icon]) => {
    const { w, h } = sizeOf(icon)
    // Wide wordmarks are unreadable in a small space, so they are left out. "-icon" says that it is the symbol without the word.
    const word = w / h > (`${id}-icon` in set.icons ? 1.5 : 2)
    return word && !id.endsWith('-icon') ? [] : [{ id: `${set.prefix}:${id}`, name: taken ? plain(id) : id }]
  })
  const own = new Set(all.map(({ name }) => flat(name)))
  const listed = !taken
    ? all
    : all.flatMap(({ id, name }): Icon[] => {
        const short = shortOf(name)
        if (fallback && [name, short, name.replace(/(io|com|ai|dev|org|sh)$/, '')].some((n) => taken.has(n))) return []
        if ((fallback ? WORDS : EVERYDAY).has(name)) return [{ id, name: `${name}-logo` }]
        return [{ id, name, ...(short !== name && (KNOWN.has(short) || ![WORDS, own, taken].some((names) => names.has(short))) && { short }) }]
      })
  return {
    rank,
    list: () => listed,
    svg(id) {
      const [prefix, name = ''] = id.split(':')
      if (prefix !== set.prefix || !Object.hasOwn(set.icons, name)) return
      const icon = set.icons[name]!
      const { w, h } = sizeOf(icon)
      const side = Math.max(w, h) * (1 + roomAround(w, h))
      const [width, height] = taken ? [side, side] : [w, h]
      const [x, y] = [(icon.left ?? 0) - (width - w) / 2, (icon.top ?? 0) - (height - h) / 2]
      return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${round(width)}" height="${round(height)}" viewBox="${round(x)} ${round(y)} ${round(width)} ${round(height)}">${icon.body.replaceAll('currentColor', INK)}</svg>`
    },
  }
}

const namesIn = ({ list }: IconSource) => list().flatMap(({ name }) => [flat(name), flat(name.replace(/^(aws|google|microsoft|apache)-/, ''))])
const general = source(lucide as IconSet, 0)
const colored = source(logos as IconSet, 1, new Set(namesIn(general)))
const oneColor = source(simple as IconSet, -1, new Set([...namesIn(general), ...namesIn(colored)]), true)

/** colored: product logos in their original colors. general: concepts in a single color. oneColor: logos that neither of them has. */
export const iconify = [colored, general, oneColor]
