export type Inline = { text: string; as?: 'strong' | 'code'; href?: string }
export type Block = { as: 'p' | 'h3' | 'pre'; lines: Inline[][] } | { as: 'ul' | 'ol'; lines: Inline[][]; start?: number }

function inline(text: string): Inline[] {
  const parts: Inline[] = []
  let end = 0
  for (const m of text.matchAll(/\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
    if (m.index > end) parts.push({ text: text.slice(end, m.index) })
    parts.push(m[1] ? { text: m[1], as: 'strong' } : m[2] ? { text: m[2], as: 'code' } : { text: m[3]!, href: m[4]! })
    end = m.index + m[0].length
  }
  if (end < text.length) parts.push({ text: text.slice(end) })
  return parts
}

/** Reads only the formatting common in the AI's replies. Anything else is shown as written. */
// ponytail: tables and nested lists are not read. Switch to a library if replies use them often.
export function parse(source: string): Block[] {
  const blocks: Block[] = []
  let open: Block | undefined
  const add = (as: Block['as'], line: Inline[], start?: number) => {
    if (open?.as !== as) blocks.push((open = { as, lines: [], ...(start !== undefined && { start }) } as Block))
    open.lines.push(line)
  }
  let fenced = false
  for (const line of source.split('\n')) {
    const item = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)/.exec(line)
    const title = /^#{1,6}\s+(.*)/.exec(line)
    if (/^\s*```/.test(line)) ((fenced = !fenced), (open = undefined))
    else if (fenced) add('pre', [{ text: line }])
    else if (!line.trim()) open = undefined
    else if (title) ((open = undefined), add('h3', inline(title[1]!)), (open = undefined))
    else if (item) add(item[1] ? 'ol' : 'ul', inline(item[2]!), item[1] ? Number(item[1]) : undefined)
    else add('p', inline(line))
  }
  return blocks
}

/** All text is inserted as plain text, so HTML in a reply never runs. */
export function markdown(source: string, write: (text: string) => (Node | string)[]) {
  const box = document.createDocumentFragment()
  const fill = (to: HTMLElement, line: Inline[]) => {
    for (const { text, as, href } of line) {
      const el = as ? document.createElement(as) : href ? Object.assign(document.createElement('a'), { href, target: '_blank', rel: 'noopener noreferrer' }) : undefined
      if (el) el.append(...(as === 'strong' ? write(text) : [text]))
      to.append(...(el ? [el] : write(text)))
    }
  }
  for (const block of parse(source)) {
    const el = document.createElement(block.as)
    if (block.as === 'ol' && block.start !== undefined) (el as HTMLOListElement).start = block.start
    block.lines.forEach((line, i) => {
      if (block.as === 'ul' || block.as === 'ol') {
        const li = document.createElement('li')
        fill(li, line)
        el.append(li)
      } else {
        if (i) el.append('\n')
        fill(el, line)
      }
    })
    box.append(el)
  }
  return box
}
