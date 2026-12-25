import type { Node } from '../model/model.ts'
import { sizing } from '../model/themes.ts'
import { textWidth } from './text.ts'

/** A table in a database design. A column is one line of text such as "name type PK", split into cells only on screen. */
export const TABLE = { head: 40, row: 26, pad: 14, title: 14, note: 11.5, text: 12.5, key: 10.5, gap: 18, icon: 18 }
const FOOT = 6
const WIDEST = 520
const KEY = /^(PK|FK|UK)(,(PK|FK|UK))*,?$/i

export function columnOf(line: string) {
  const words = line.trim().split(/\s+/)
  const name = words.shift()!
  return {
    name,
    type: words.filter((w) => !KEY.test(w)).join(' '),
    keys: words
      .filter((w) => KEY.test(w))
      .join()
      .toUpperCase()
      .replace(/,+/g, ' ')
      .trim(),
  }
}

/** Measured with the widest font, so that the size is the same in every theme. */
const widest = Math.max(...sizing.map(({ font }) => font.scale * font.advance))
const measure = (text: string, size: number) => textWidth(text, size) * widest

export interface TableSize {
  w: number
  h: number
  /** Where the type and the keys start */
  type: number
  key: number
}
const sizes = new WeakMap<Node, TableSize>()
/** The size follows from the contents. It is not stored, because the table grows by itself when a column is added. */
export function tableOf(n: Node): TableSize {
  let size = sizes.get(n)
  if (!size) {
    const rows = n.columns!.map(columnOf)
    const wide = (pick: (row: (typeof rows)[number]) => string, at: number) => Math.max(0, ...rows.map((r) => measure(pick(r), at)))
    const [name, type, key] = [wide((r) => r.name, TABLE.text), wide((r) => r.type, TABLE.text), wide((r) => r.keys, TABLE.key)]
    const head = measure(n.label, TABLE.title) + (n.note ? TABLE.gap / 2 + measure(n.note, TABLE.note) : 0) + (n.icon ? TABLE.icon + 8 : 0)
    const w = Math.ceil(Math.min(WIDEST, Math.max(176, TABLE.pad * 2 + Math.max(head * 1.06, name + (type && TABLE.gap + type) + (key && TABLE.gap + key)))))
    sizes.set(n, (size = { w, h: TABLE.head + rows.length * TABLE.row + FOOT, type: TABLE.pad + name + TABLE.gap, key: w - TABLE.pad - key }))
  }
  return size
}
