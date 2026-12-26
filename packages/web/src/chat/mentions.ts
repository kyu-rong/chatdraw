/** A box or group in the diagram. If several share a name, ids holds all of them. */
export interface Named {
  ids: string[]
  label: string
  icon?: string
}
/** tail is a Korean particle or punctuation attached to the name. It keeps them together at line breaks. */
export type Piece = { text: string } | { named: Named; tail: string } | { product: string }

const JOSA = '(?:은|는|이|가|을|를|과|와|의|에게|에서|에|으로|로|도|만|부터|까지|보다|처럼|마다|이나|나|이랑|랑|하고|입니다|이며|이고|인|라는|밖에|대로|들)*'
/** A character that continues a word. Chinese has no spaces, so its characters never do. */
const WORD = '(?!\\p{Script=Han})[\\p{L}\\p{N}]'
const END = `(?!${WORD})`
/** Names that may have a logo. Only English words with a capital letter are considered. */
const PRODUCT = '(?:(?:Amazon|AWS|Apache|Azure|Google|Microsoft) )?(?=[\\w.+-]*[A-Z])[A-Za-z][\\w.+-]*[\\w+]'
/** Words that would find the wrong logo */
const GENERIC = new Set(['AI', 'HTTP'])

/**
 * Finds names from the diagram and product names in text. A name counts only if written exactly.
 * "앱이" is "앱" (app) with a particle, but "앱스토어" (app store) is another word.
 */
export function mentions(text: string, names: Map<string, Named>): Piece[] {
  // Longer names first, so that "주문 DB" (order DB) is not read as "DB".
  const labels = [...names.keys()].sort((a, b) => b.length - a.length).map((label) => RegExp.escape(label))
  const named = labels.length ? `(?<name>${labels.join('|')})(?<tail>${JOSA}${END}[.,)，。、；：）]*)|` : ''
  const pieces: Piece[] = []
  let end = 0
  for (const m of text.matchAll(new RegExp(`(?<!${WORD})(?:${named}(?<product>${PRODUCT})(?=${JOSA}${END}))`, 'gu'))) {
    const { name, tail, product } = m.groups!
    // The first word of an English sentence is capitalized even if it is not a product.
    if (product && (GENERIC.has(product) || (/(^|[.!?:]\s+|\n)$/.test(text.slice(0, m.index)) && /^ [a-z]/.test(text.slice(m.index + product.length))))) continue
    if (m.index > end) pieces.push({ text: text.slice(end, m.index) })
    pieces.push(name ? { named: names.get(name)!, tail: tail! } : { product: product! })
    end = m.index + m[0].length
  }
  if (end < text.length) pieces.push({ text: text.slice(end) })
  return pieces
}
