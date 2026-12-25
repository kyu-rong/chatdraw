import type { Node } from '../model/model.ts'

/** The server and the browser must agree, so text width is a generous estimate instead of a measurement. */
export const textWidth = (text: string, size: number) => [...text].reduce((w, ch) => w + (/[\u1100-\uffff]/.test(ch) ? 0.95 : /[A-Z@%&MW]/.test(ch) ? 0.7 : 0.56), 0) * size

/** Splits text into the characters people see, so that emoji and combining marks are never cut in half. */
const segmenter = new Intl.Segmenter()
const graphemes = (text: string) => Array.from(segmenter.segment(text), (s) => s.segment)
/** Scripts written without spaces (Chinese, Japanese, Thai and others) can break a line inside a word. */
export const breaksAnywhere = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}]/u

export function wrap(text: string, size: number, width: number, maxLines: number): string[] {
  const lines = ['']
  // Break at spaces first, and inside a word only when the word is too long.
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

/** Evens out the line lengths without changing the number of lines. The last line is never left with just a character or two. */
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
/** The lines and size of borderless text. The size is computed from the text instead of stored, and lines wrap only when w is set. */
export function textOf(n: Pick<Node, 'label' | 'size' | 'w'>) {
  const size = n.size ?? 20
  const lines = n.label.split('\n').flatMap((line) => wrap(line, size, n.w ? n.w - TEXT_PAD * 2 : Infinity, Infinity))
  const w = n.w ?? Math.ceil(Math.max(size / 2, ...lines.map((line) => textWidth(line, size)))) + TEXT_PAD * 2
  return { size, lines, w, h: Math.ceil(lines.length * size * 1.3) + TEXT_PAD * 2 }
}
