/** 그림 속 블록이나 묶음. 이름이 같은 것이 여럿이면 ids에 모두 담는다. */
export interface Named {
  ids: string[]
  label: string
  icon?: string
}
/** tail은 이름에 바로 붙은 조사와 문장 부호. 줄이 바뀔 때 이름과 떨어지지 않게 한다. */
export type Piece = { text: string } | { named: Named; tail: string } | { product: string }

const JOSA = '(?:은|는|이|가|을|를|과|와|의|에게|에서|에|으로|로|도|만|부터|까지|보다|처럼|마다|이나|나|이랑|랑|하고|입니다|이며|이고|인|라는|밖에|대로|들)*'
const END = '(?![\\p{L}\\p{N}])'
/** 로고가 있을 만한 이름. 대문자가 들어간 영어 낱말만 본다. */
const PRODUCT = '(?:(?:Amazon|AWS|Apache|Azure|Google|Microsoft) )?(?=[\\w.+-]*[A-Z])[A-Za-z][\\w.+-]*[\\w+]'
/** 찾으면 엉뚱한 로고가 나오는 말 */
const GENERIC = new Set(['AI', 'HTTP'])

/**
 * 글에서 그림 속 이름과 제품 이름을 찾는다. 이름은 적은 그대로일 때만 인정한다.
 * "앱이"는 "앱"이지만 "앱스토어"는 아니다.
 */
export function mentions(text: string, names: Map<string, Named>): Piece[] {
  // 긴 이름을 먼저 찾아야 "주문 DB"를 "DB"로 읽지 않는다.
  const labels = [...names.keys()].sort((a, b) => b.length - a.length).map((label) => RegExp.escape(label))
  const named = labels.length ? `(?<name>${labels.join('|')})(?<tail>${JOSA}${END}[.,)]*)|` : ''
  const pieces: Piece[] = []
  let end = 0
  for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(?:${named}(?<product>${PRODUCT})(?=${JOSA}${END}))`, 'gu'))) {
    const { name, tail, product } = m.groups!
    // 영어 문장의 첫 낱말은 제품이 아니어도 대문자로 시작한다.
    if (product && (GENERIC.has(product) || (/(^|[.!?:]\s+|\n)$/.test(text.slice(0, m.index)) && /^ [a-z]/.test(text.slice(m.index + product.length))))) continue
    if (m.index > end) pieces.push({ text: text.slice(end, m.index) })
    pieces.push(name ? { named: names.get(name)!, tail: tail! } : { product: product! })
    end = m.index + m[0].length
  }
  if (end < text.length) pieces.push({ text: text.slice(end) })
  return pieces
}
