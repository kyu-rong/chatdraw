import logos from '@iconify-json/logos/icons.json' with { type: 'json' }
import lucide from '@iconify-json/lucide/icons.json' with { type: 'json' }

interface IconData { body: string; width?: number; height?: number; left?: number; top?: number }
interface IconSet { prefix: string; icons: Record<string, IconData>; width?: number; height?: number }

/** logos: 제품 로고(원래 색). lucide: 일반 개념(단색). 세트를 추가하려면 이 배열에 넣는다. */
const sets = [logos, lucide] as IconSet[]
const INK = '#1c1c1c'

const sizeOf = (set: IconSet, icon: IconData) => ({ w: icon.width ?? set.width ?? 16, h: icon.height ?? set.height ?? 16 })

const index = sets.flatMap((set) =>
  Object.entries(set.icons).flatMap(([name, icon]) => {
    const { w, h } = sizeOf(set, icon)
    // 가로로 긴 워드마크는 작은 칸에서 읽을 수 없으므로 후보에서 제외한다.
    return w / h > 1.5 ? [] : [{ id: `${set.prefix}:${name}`, name, brand: set.prefix === 'logos' }]
  }),
)

export function searchIcons(query: string, limit = 6): string[] {
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
  if (words.length === 0) return []
  const joined = words.join('-')
  return index
    .map(({ id, name, brand }) => {
      const bare = name.replace(/-icon$/, '')
      if (bare === joined || bare.replaceAll('-', '') === words.join('')) return { id, score: 100 + (brand ? 1 : 0) }
      const parts = bare.split('-')
      const hits = words.filter((w) => parts.includes(w)).length
      const partial = words.filter((w) => w.length > 2 && bare.includes(w)).length
      return { id, score: hits * 10 + partial * 3 - parts.length * 0.5 + (brand ? 1 : 0) - (hits + partial ? 0 : 100) }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit)
    .map((x) => x.id)
}

export function iconSvg(id: string): string | undefined {
  const [prefix, name = ''] = id.split(':')
  const set = sets.find((s) => s.prefix === prefix)
  if (!set || !Object.hasOwn(set.icons, name)) return undefined
  const icon = set.icons[name]!
  const { w, h } = sizeOf(set, icon)
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="${icon.left ?? 0} ${icon.top ?? 0} ${w} ${h}">${icon.body.replaceAll('currentColor', INK)}</svg>`
}
