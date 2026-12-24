import type { Node } from '../model/model.ts'

/** 서버와 브라우저의 결과가 같아야 하므로 글자 폭은 실측하지 않고 넉넉하게 어림한다. */
export const textWidth = (text: string, size: number) => [...text].reduce((w, ch) => w + (/[\u1100-\uffff]/.test(ch) ? 0.95 : /[A-Z@%&MW]/.test(ch) ? 0.7 : 0.56), 0) * size

/** 이모지나 결합 문자를 중간에서 자르지 않도록 사람이 보는 글자 단위로 나눈다. */
const segmenter = new Intl.Segmenter()
const graphemes = (text: string) => Array.from(segmenter.segment(text), (s) => s.segment)
/** 띄어쓰기 없이 쓰는 문자(중국어, 일본어, 태국어 등)는 단어 중간에서 줄을 바꿔도 자연스럽다. */
export const breaksAnywhere = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}]/u

export function wrap(text: string, size: number, width: number, maxLines: number): string[] {
  const lines = ['']
  // 띄어쓰기에서 먼저 나누고, 한 단어가 너무 길면 글자에서 나눈다.
  for (const word of text.split(/\s+/).flatMap((w) => (textWidth(w, size) > width ? graphemes(w).map((c, i) => (i ? `\0${c}` : c)) : [w]))) {
    const glue = word.startsWith('\0') || lines.at(-1) === '' ? '' : ' '
    const next = lines.at(-1)! + glue + word.replace('\0', '')
    if (textWidth(next, size) <= width || lines.at(-1) === '') lines[lines.length - 1] = next
    else lines.push(word.replace('\0', ''))
  }
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  let last = kept[maxLines - 1]!
  while (last && textWidth(`${last}…`, size) > width) last = graphemes(last).slice(0, -1).join('')
  kept[maxLines - 1] = `${last}…`
  return kept
}

/** 줄 수는 그대로 두고 줄의 길이를 고르게 한다. 마지막 줄에 한두 글자만 남지 않는다. */
export function balance(text: string, size: number, width: number, maxLines: number): string[] {
  let lines = wrap(text, size, width, maxLines)
  const count = wrap(text, size, width, Infinity).length
  if (lines.length < 2 || count > maxLines) return lines
  const longest = Math.max(...text.split(/\s+/).map((word) => textWidth(word, size)))
  for (let w = width - size / 2; w >= longest; w -= size / 2) {
    const next = wrap(text, size, w, Infinity)
    if (next.length > count) break
    lines = next
  }
  return lines
}

export const TEXT_PAD = 4
/** 테두리 없는 글자의 줄과 크기. 크기는 저장하지 않고 글자에서 계산하며, w를 정했을 때만 그 폭에서 줄을 바꾼다. */
export function textOf(n: Pick<Node, 'label' | 'size' | 'w'>) {
  const size = n.size ?? 20
  const lines = n.label.split('\n').flatMap((line) => wrap(line, size, n.w ? n.w - TEXT_PAD * 2 : Infinity, Infinity))
  const w = n.w ?? Math.ceil(Math.max(size / 2, ...lines.map((line) => textWidth(line, size)))) + TEXT_PAD * 2
  return { size, lines, w, h: Math.ceil(lines.length * size * 1.3) + TEXT_PAD * 2 }
}
