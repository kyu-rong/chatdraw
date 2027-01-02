import { iconify } from './iconify.ts'
import { Folder, OWN_RANK } from './folder.ts'
import { people } from './people.ts'

export { MAX_SVG, idOfOwn } from './folder.ts'

export interface Icon {
  id: string
  /** The name used for search, with words joined by hyphens. */
  name: string
  /** A shorter name that people use for the same thing */
  short?: string
  /** What it shows in Korean, also used for search */
  ko?: string
  /** The same in Chinese */
  zh?: string
}

/** "걷기" and "걷다" also find "걷는다". A word that matches as it is comes first. */
const inKorean = (word: string, ko: string) => {
  if (ko.includes(word)) return 5
  const stem = word.replace(/(하기|하다|기|다)$/, '')
  return stem && stem !== word && ko.split(' ').some((w) => w.startsWith(stem)) ? 3 : 0
}

/** Words that name the same product with or without them. "ecs" is "aws-ecs" and "apache kafka" is "kafka". */
const VENDORS = new Set(['aws', 'google', 'cloud', 'azure', 'microsoft', 'apache'])

const wordsOf = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => (word === 'amazon' ? 'aws' : word))

/** Where icons come from. To add a set or a remote store, implement just this. */
export interface IconSource {
  /** How much to prefer it when scores are equal */
  rank: number
  list(): Icon[]
  svg(id: string): string | undefined
}

const builtIn: IconSource[] = [...iconify, people]

/**
 * The library of icons to choose from. It does not know which diagram uses what.
 * A diagram file keeps its own copy of the icons it uses, so it stays the same even if they disappear or change here.
 */
export class IconLibrary {
  own: Folder
  private sources: IconSource[]

  constructor(dir: string, sources = builtIn) {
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
   * The one icon a name refers to. An id works as well.
   * A wrong icon is worse than none, so it never picks one that is merely similar.
   */
  pick(query: string): string | undefined {
    if (this.svg(query)) return query
    const words = wordsOf(query.replace(/^\w+:/, ''))
    const bare = words.filter((w) => !VENDORS.has(w))
    const all = this.sources.toSorted((a, b) => b.rank - a.rank).flatMap((s) => s.list())
    const named = (name: string) => name && all.find((i) => i.name.replaceAll('-', '') === name || i.short === name)?.id
    const exact = named(wordsOf(query).join('')) || named(words.join('')) || named(wordsOf(query.replace(/\.(io|com|ai|dev|org|sh)$/i, '')).join(''))
    if (exact) return exact
    if (bare.length < words.length) return named(bare.join('')) || undefined
    // A name without its company is trusted only if it is a single word. "api gateway" may not mean the AWS product.
    return words.length === 1 && words[0] !== 'logo' ? all.find(({ name }) => name.split('-').length === 2 && VENDORS.has(name.split('-')[0]!) && name.split('-')[1] === words[0])?.id : undefined
  }

  /** Without a query, shows the icons the user added. */
  search(query: string, limit = 6): string[] {
    const words = wordsOf(query)
    if (words.length === 0)
      return this.sources
        .flatMap((source) => (source.rank === OWN_RANK ? source.list() : []))
        .slice(0, limit)
        .map((icon) => icon.id)
    const joined = words.join('')
    return this.sources
      .flatMap(({ rank, list }) =>
        list().map(({ id, name, short, ko = '', zh = '' }) => {
          if (name.replaceAll('-', '') === joined || short === joined) return { id, score: 100 + rank }
          const parts = name.split('-')
          const hits = words.filter((w) => parts.includes(w)).length
          const partial = words.filter((w) => (w.length > 2 || /[^a-z0-9]/.test(w)) && name.includes(w)).length
          const translated = words.reduce((sum, w) => sum + inKorean(w, ko) + (/\p{Script=Han}/u.test(w) && zh.includes(w) ? 5 : 0), 0)
          return { id, score: hits || partial || translated ? hits * 10 + partial * 3 + translated - parts.length * 0.5 + rank : 0 }
        }),
      )
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, limit)
      .map((x) => x.id)
  }
}

/** The library for a diagram that keeps its own uploaded icons somewhere else. Only their ids are known here, so svg just tells that they exist. */
export function libraryWith(ids: string[]) {
  const icons = ids.map((id) => ({ id, name: id.slice('mine:'.length, -'-12345678'.length) }))
  const uploaded: IconSource = { rank: OWN_RANK, list: () => icons, svg: (id) => (ids.includes(id) ? '<svg xmlns="http://www.w3.org/2000/svg"/>' : undefined) }
  return new IconLibrary('', [uploaded, ...builtIn])
}
