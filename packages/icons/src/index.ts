import { iconify } from './iconify.ts'
import { Folder } from './folder.ts'

export interface Icon {
  id: string
  /** 검색에 쓰는 이름. 낱말을 하이픈으로 잇는다. */
  name: string
}

/** 있거나 없어도 같은 제품을 가리키는 말. "ecs"는 "aws-ecs"이고 "apache kafka"는 "kafka"이다. */
const VENDORS = new Set(['aws', 'google', 'cloud', 'azure', 'microsoft', 'apache'])

const wordsOf = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => (word === 'amazon' ? 'aws' : word))

/** 아이콘이 나오는 곳. 새 세트나 원격 저장소를 더할 때 이것만 구현한다. */
export interface IconSource {
  /** 점수가 같을 때 앞세우는 정도 */
  rank: number
  list(): Icon[]
  svg(id: string): string | undefined
}

/**
 * 고를 수 있는 아이콘의 보관함. 어떤 그림이 무엇을 쓰는지는 모른다.
 * 그림에 쓴 아이콘은 그림 파일이 원본을 따로 가지므로, 여기서 사라지거나 바뀌어도 그림은 그대로다.
 */
export class IconLibrary {
  own: Folder
  private sources: IconSource[]

  constructor(dir: string, sources: IconSource[] = iconify) {
    this.own = new Folder(dir)
    this.sources = [this.own, ...sources]
  }

  svg(id: string): string | undefined {
    for (const source of this.sources) {
      const svg = source.svg(id)
      if (svg) return svg
    }
  }

  /**
   * 이름이 가리키는 아이콘 하나. id를 그대로 주어도 된다.
   * 엉뚱한 아이콘은 없는 것보다 나쁘므로, 비슷하기만 한 것은 고르지 않는다.
   */
  pick(query: string): string | undefined {
    if (this.svg(query)) return query
    const words = wordsOf(query.replace(/^\w+:/, ''))
    const bare = words.filter((w) => !VENDORS.has(w))
    const all = this.sources.toSorted((a, b) => b.rank - a.rank).flatMap((s) => s.list())
    const named = (name: string) => name && all.find((i) => i.name.replaceAll('-', '') === name)?.id
    const exact = named(words.join(''))
    if (exact) return exact
    if (bare.length < words.length) return named(bare.join('')) || undefined
    // 회사 이름 없이 부르는 것은 한 낱말일 때만 믿는다. "api gateway"는 AWS의 제품이 아닐 수 있다.
    return words.length === 1 ? all.find(({ name }) => name.split('-').length === 2 && VENDORS.has(name.split('-')[0]!) && name.split('-')[1] === words[0])?.id : undefined
  }

  /** 검색어가 없으면 직접 넣은 아이콘을 보여 준다. */
  search(query: string, limit = 6): string[] {
    const words = wordsOf(query)
    if (words.length === 0)
      return this.own
        .list()
        .slice(0, limit)
        .map((icon) => icon.id)
    const joined = words.join('')
    return this.sources
      .flatMap(({ rank, list }) =>
        list().map(({ id, name }) => {
          if (name.replaceAll('-', '') === joined) return { id, score: 100 + rank }
          const parts = name.split('-')
          const hits = words.filter((w) => parts.includes(w)).length
          const partial = words.filter((w) => (w.length > 2 || /[^a-z0-9]/.test(w)) && name.includes(w)).length
          return { id, score: hits || partial ? hits * 10 + partial * 3 - parts.length * 0.5 + rank : 0 }
        }),
      )
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, limit)
      .map((x) => x.id)
  }
}
