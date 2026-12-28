import type { Doc, Node } from './model.ts'

/** There are nine looks for people, numbered 1 to 9. 0 is a person without a look yet. */
const LOOKS = [1, 2, 3, 4, 5, 6, 7, 8, 9]

/** The people in a picture: "people:teach-1-3" has two, with looks 1 and 3. */
export const partsOf = (icon = '') => {
  const [, action, numbers] = icon.match(/^(people:[a-z-]*[a-z])((?:-\d)+)$/) ?? []
  return action && numbers ? { action, looks: numbers.slice(1).split('-').map(Number) } : undefined
}

/** "Mina", "mina" and " Mina " are one person. */
const keyOf = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * Puts a node in the diagram and gives the people in its picture their looks. The list is kept in `meta.cast`, so a name
 * has one look in every picture, even after all of its boxes were deleted and drawn again. A person without a name goes by
 * the place in the picture, so the main person is the same everywhere. Nobody has to remember a number.
 */
export function putCast(doc: Doc, node: Node): Doc {
  const put = (next: Node, meta = doc.meta): Doc => ({ ...doc, meta, nodes: { ...doc.nodes, [node.id]: next } })
  const parts = partsOf(node.icon)
  if (!parts) {
    const { people: _people, ...rest } = node
    return put(node.people ? rest : node)
  }
  const cast = { ...doc.meta.cast }
  const looks = parts.looks.map((_, place) => {
    const key = keyOf(node.people?.[place] ?? '') || `#${place}`
    if (Object.hasOwn(cast, key)) return cast[key]!
    const taken = new Set(Object.values(cast))
    let look = LOOKS.find((n) => !taken.has(n))
    if (!look) {
      // Everyone has a look already, so take one that no picture shows any more. With more than nine people, looks repeat.
      const shown = new Set(Object.values(doc.nodes).flatMap((n) => (n.id === node.id ? [] : (partsOf(n.icon)?.looks ?? []))))
      const here = new Set(node.people?.map((name) => cast[keyOf(name)]))
      look = LOOKS.find((n) => !shown.has(n) && !here.has(n))
      if (look) for (const [name, n] of Object.entries(cast)) if (n === look) delete cast[name]
      look ??= LOOKS[Object.keys(cast).length % LOOKS.length]!
    }
    return (cast[key] = look)
  })
  const same = Object.keys(cast).length === Object.keys(doc.meta.cast ?? {}).length && Object.keys(cast).every((key) => doc.meta.cast?.[key] === cast[key])
  return put({ ...node, icon: [parts.action, ...looks].join('-') }, same ? doc.meta : { ...doc.meta, cast })
}
