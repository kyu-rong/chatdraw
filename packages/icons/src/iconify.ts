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

function source(set: IconSet, rank: number): IconSource {
  const sizeOf = (icon: IconData) => ({ w: icon.width ?? set.width ?? 16, h: icon.height ?? set.height ?? 16 })
  const all = Object.entries(set.icons).flatMap(([name, icon]) => {
    const { w, h } = sizeOf(icon)
    // 가로로 긴 워드마크는 작은 칸에서 읽을 수 없으므로 후보에서 제외한다.
    return w / h > 1.5 ? [] : [{ id: `${set.prefix}:${name}`, name: name.replace(/-icon$/, '') }]
  })
  return {
    rank,
    list: () => all,
    svg(id) {
      const [prefix, name = ''] = id.split(':')
      if (prefix !== set.prefix || !Object.hasOwn(set.icons, name)) return
      const icon = set.icons[name]!
      const { w, h } = sizeOf(icon)
      return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="${icon.left ?? 0} ${icon.top ?? 0} ${w} ${h}">${icon.body.replaceAll('currentColor', INK)}</svg>`
    },
  }
}

/** logos: 제품 로고(원래 색). lucide: 일반 개념(단색). */
export const iconify = [source(logos as IconSet, 1), source(lucide as IconSet, 0)]
