import assert from 'node:assert/strict'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import {
  boxOf,
  buildScene,
  commands,
  docSchema,
  emptyDoc,
  execute,
  groupBoxes,
  lookKeys,
  messagesWith,
  zoneBoxes,
  type Command,
  type CommandName,
  type Doc,
  type Pt,
} from '../../../packages/core/src/index.ts'
import { openApp, skip, type Person } from './hands.ts'

const me = { kind: 'human', id: 'person', name: '' } as const
const docOf = (p: Person) => p.did.reduce((doc, batch) => execute(doc, batch, me), emptyDoc())
/** From the diagram to the screen, while the name of the last box is being typed in its middle */
async function placed(p: Person) {
  const { x, y, w, h } = boxOf(Object.values(docOf(p).nodes).at(-1)!)
  const [sx, sy] = await p.look<Pt>(`(({ x, y, width, height }) => [x + width / 2, y + height / 2])(document.querySelector('#label').getBoundingClientRect())`)
  return (at: { x: number; y: number }): Pt => [at.x + sx - x - w / 2, at.y + sy - y - h / 2]
}
/** Not one of the icons from before the search, which disappear when the results arrive */
const foundIcon = '#icon-results:not(:has([title="user"])) button'
const toolbar = (tool: string) => `nav [data-action="${tool}"]`
const from = (p: Person) => ({
  async tool(name: string, a: readonly [number, number], b: readonly [number, number]) {
    await p.press(toolbar(name))
    await p.drag(a, b)
  },
  /** Something from the + list */
  async more(action: string) {
    await p.press('#add-open')
    await p.press(`#add [data-action="${action}"]`)
  },
  async look(key: string, ...values: (string | number)[]) {
    const list = ['stroke', 'weight', 'line', 'rough'].includes(key) ? 'lineStyle' : 'sliders'
    const menu = key === 'fill' ? '#panel [data-swatch="fill"] > summary' : `#panel summary[data-glyph="${list}"]`
    await p.press(menu)
    for (const value of values) await p.press(`#panel [data-look="${key}"] [data-value="${value}"]`)
    await p.press(menu)
  },
  async name(text: string, note?: string) {
    await p.type(text)
    if (note) {
      await p.key('Shift+Enter')
      await p.type(note)
    }
    await p.key('Enter')
  },
})

/**
 * What the AI can draw, a person has to be able to draw as well. This is checked by doing it: each entry below uses the real app
 * with a pointer and a keyboard, starting from an empty canvas, and the results are compared with everything a document and the
 * commands can hold. So a new command, field or value fails here until a person can really make it.
 */
const ways: Record<string, (p: Person) => Promise<void>> = {
  'a box with everything a box can have': async (p) => {
    const { tool, look, name } = from(p)
    await tool('rect', [500, 400], [700, 480])
    await p.drag([706, 486], [740, 500])
    await p.key('Enter')
    await name('API', 'Fargate')
    await p.press('#panel [data-action="emphasis"]')
    await look('stroke', 'red')
    await look('fill', 'green')
    await look('weight', 1, 2, 3)
    await look('line', 'dashed', 'dotted', 'solid')
    await look('rough', 0, 1, 2)
    await look('corners', 'sharp', 'round')
    await p.press('#panel summary[data-glyph="sliders"]')
    await p.press('#opacity')
    for (const shape of ['pill', 'ellipse', 'diamond', 'rect']) await p.press(`#panel [data-shape="${shape}"]`)
    for (const scale of ['large', 'wide', 'normal']) await p.press(`#panel [data-scale="${scale}"]`)
  },
  'names of groups, zones and arrows to find': async (p) => {
    const { more, name, tool } = from(p)
    const find = async (words: string) => {
      await p.key('Mod+F')
      await p.type(words)
      const count = await p.look<string>(`document.querySelector('#find-count').textContent`)
      await p.key('Escape')
      await p.key('Enter')
      const found = await p.look<string>(`document.querySelector('#label').value`)
      await p.key('Escape')
      return [count, found]
    }
    await more('newArea')
    await p.drag([300, 250], [600, 500])
    await name('Kitchen')
    await tool('rect', [750, 320], [880, 390])
    await tool('arrow', [760, 355], [590, 355])
    await p.key('Enter')
    await name('orders')
    assert.deepEqual(await find('kitch'), ['1 / 1', 'Kitchen'])
    assert.deepEqual(await find('order'), ['1 / 1', 'orders'])
  },
  'a link, an icon and a turned box': async (p) => {
    const { tool, more, name } = from(p)
    await more('newIcon')
    await p.type('redis')
    await p.press(foundIcon)
    await name('Redis')
    await p.press('#panel [data-action="link"]')
    await p.type('example.com')
    await p.key('Enter')
    await tool('rect', [500, 200], [600, 280])
    await p.drag([550, 167], [650, 240])
    await p.press('#panel summary[data-glyph="layers"]')
    await p.press('#panel [data-action="back"]')
  },
  'text, tables and people': async (p) => {
    const { more, name, look } = from(p)
    await p.press(toolbar('text'))
    await p.click([300, 300])
    await p.type('A note')
    await p.key('Escape')
    await look('size', 28)
    await more('newTable')
    await name('orders')
    await more('newPerson')
    await p.press('#people-results button')
    await p.type('Mina')
    await p.key('Enter')
    await name('Customer')
    await p.press('#panel [data-action="icon"]')
    await p.type('Joon')
    await p.key('Enter')
    await p.press('#panel [data-action="icon"]')
    await p.press('#people-other')
    await p.press('#people-icons')
    await p.type('redis')
    await p.press(foundIcon)
    await p.press('#title')
    await p.type('Orders')
    await p.key('Enter')
    await p.press('#theme-open')
    await p.press('#themes [data-theme="sketch"]')
  },
  'what an arrow can look like': async (p) => {
    const { tool, look, name } = from(p)
    await tool('rect', [300, 300], [440, 380])
    await tool('rect', [800, 300], [940, 380])
    await tool('rect', [800, 560], [940, 640])
    await tool('arrow', [430, 340], [805, 340])
    await p.key('Enter')
    await name('orders')
    await p.press('#panel [data-action="emphasis"]')
    await look('heads', 'none', 'both', 'end')
    await look('stroke', 'blue')
    await look('weight', 1, 2, 3)
    await look('line', 'solid', 'dotted', 'dashed')
    await look('rough', 0, 1, 2)
    await p.press('#panel summary[data-glyph="sliders"]')
    await p.press('#opacity')
    await p.press('#panel [data-action="reverse"]')
  },
  'zooming twice without waiting for the first to finish': async (p) => {
    const zoom = () => p.look<string>(`document.querySelector('#zoom').textContent.trim()`)
    await p.key('Mod+-')
    await p.key('Mod+-')
    await new Promise((done) => setTimeout(done, 600))
    assert.equal(await zoom(), '64%')
  },
  'where an arrow goes': async (p) => {
    const { tool, name } = from(p)
    await tool('rect', [300, 250], [440, 330])
    await tool('rect', [800, 450], [940, 530])
    const [a, b] = [{ l: [305, 290], r: [435, 290], t: [370, 254], b: [370, 326] } as const, { l: [805, 490], r: [935, 490], t: [870, 454], b: [870, 526] } as const]
    for (const [from, to] of [
      ['l', 't'],
      ['t', 'r'],
      ['b', 'b'],
      ['r', 'l'],
    ] as const) {
      if (from !== 'l') await p.key('Delete')
      await tool('arrow', a[from], b[to])
      const doc = docOf(p)
      const { points } = buildScene(doc).shapes.find((s) => s.kind === 'edge')!
      const legs = points!.slice(1).map((q, i) => [points![i]!, q] as const)
      const [[x, y], [u, v]] = legs.slice(1, -1).sort((m, n) => Math.hypot(n[0][0] - n[1][0], n[0][1] - n[1][1]) - Math.hypot(m[0][0] - m[1][0], m[0][1] - m[1][1]))[0]!
      const box = Object.values(doc.nodes)[0]!
      const middle = [(x + u) / 2 + 300 - box.x, (y + v) / 2 + 250 - box.y] as const
      await p.drag(middle, [middle[0] + 30, middle[1] + 30])
    }
    await p.key('Enter')
    await name('orders')
    const doc = docOf(p)
    const words = buildScene(doc).shapes.find((s) => s.kind === 'edge')!
    const text = words.prims.find((q) => q.kind === 'text')!
    const box = Object.values(doc.nodes)[0]!
    const at = [words.x + text.x + 300 - box.x, words.y + text.y + 250 - box.y] as const
    await p.drag(at, [at[0] + 20, at[1] + 40])
    await p.click(at, 1)
  },
  'the order of messages': async (p) => {
    const { tool } = from(p)
    await p.press('[data-structure="sequence"]')
    await p.press('#chat-close')
    await tool('rect', [300, 250], [440, 330])
    await tool('rect', [700, 250], [840, 330])
    await tool('arrow', [430, 290], [705, 290])
    await tool('arrow', [430, 290], [705, 290])
    const doc = docOf(p)
    const box = Object.values(doc.nodes)[0]!
    const { x, y } = messagesWith(doc, Object.values(doc.edges)[1]!)!.map((m) => ({ x: 500, y: m.y + 250 - box.y }))[1]!
    await p.drag([x, y], [x, y - 90])
  },
  'relations between tables': async (p) => {
    const { more, name, look, tool } = from(p)
    await p.press('[data-structure="erd"]')
    await p.press('#chat-close')
    await more('newTable')
    const at = await placed(p)
    await name('users')
    await p.key('Enter')
    await p.type('users')
    await p.key('Shift+Enter')
    await p.type('id uuid PK')
    await p.key('Mod+Enter')
    await more('newTable')
    await name('orders')
    const [a, b] = Object.values(docOf(p).nodes).map(boxOf)
    await tool('arrow', at({ x: a!.x + a!.w / 2, y: a!.y + 20 }), at({ x: b!.x + b!.w / 2, y: b!.y + 20 }))
    await look('relation', '1:1', '1:N', 'N:M')
  },
  'boundaries around boxes, and one inside another': async (p) => {
    const { tool, name, look } = from(p)
    await tool('rect', [350, 300], [480, 370])
    await tool('rect', [550, 300], [680, 370])
    await p.key('Mod+A')
    await p.key('Mod+G')
    await name('Zone A')
    await look('fill', 'blue')
    await p.press('#panel [data-action="emphasis"]')
    await p.press('#panel [data-action="icon"]')
    await p.type('cloud')
    await p.press(foundIcon)
    // A box drawn inside a boundary belongs to it.
    await tool('rect', [490, 310], [540, 360])
    const { nodes, groups } = docOf(p)
    assert.deepEqual(
      Object.values(nodes).map((n) => n.group),
      Array(3).fill(Object.keys(groups)[0]),
    )
    await p.key('Mod+G')
    await name('Subnet')
    await p.key('Mod+Alt+BracketLeft')
  },
  'an area on an empty canvas, with others inside it': async (p) => {
    const { more, name, look, tool } = from(p)
    await more('newArea')
    await p.drag([250, 200], [1000, 700])
    await name('VPC', '10.0.0.0/16')
    await look('stroke', 'blue')
    await look('line', 'dotted', 'dashed', 'solid')
    await look('fill', 'blue')
    await p.press('#panel [data-action="emphasis"]')
    await p.press('#panel [data-action="icon"]')
    await p.type('cloud')
    await p.press(foundIcon)
    await more('newArea')
    await p.drag([300, 300], [600, 600])
    await name('Zone A')
    await tool('rect', [350, 400], [480, 470])
    await p.drag([450, 315], [450, 335])
  },
  'a boundary with a box beside it, together in another one': async (p) => {
    const { more, name, tool } = from(p)
    await tool('rect', [350, 300], [480, 370])
    await tool('rect', [550, 300], [680, 370])
    await p.key('Mod+A')
    await p.key('Mod+G')
    await name('Zone A')
    await tool('rect', [850, 300], [980, 370])
    await p.key('Mod+A')
    await p.key('Mod+G')
    await name('Region')
    await more('newArea')
    await p.drag([250, 180], [1100, 480])
    await name('Cloud')
    await p.key('Mod+Alt+BracketLeft')
  },
  'a boundary around two zones, and one around a single zone': async (p) => {
    const { more, name } = from(p)
    for (const [label, a, b] of [
      ['Zone A', [400, 320], [670, 560]],
      ['Zone B', [730, 320], [1000, 560]],
      ['VPC', [370, 240], [1030, 590]],
      ['Region', [340, 200], [1060, 620]],
    ] as const) {
      await more('newArea')
      await p.drag(a, b)
      await name(label)
    }
    const { groups } = docOf(p)
    const inside = Object.values(groups).map((g) => [g.label, g.parent && groups[g.parent]!.label])
    assert.deepEqual(inside, [
      ['Zone A', 'VPC'],
      ['Zone B', 'VPC'],
      ['VPC', 'Region'],
      ['Region', undefined],
    ])
  },
  'two groups and an empty area, moved together': async (p) => {
    const { more, name, tool } = from(p)
    for (const [label, x] of [
      ['Shop', 300],
      ['Kitchen', 700],
    ] as const) {
      await more('newArea')
      await p.drag([x, 300], [x + 300, 600])
      await name(label)
      for (const y of [360, 480]) await tool('rect', [x + 60, y], [x + 220, y + 70])
    }
    await more('newArea')
    await p.drag([300, 640], [500, 760])
    await name('Yard')
    /** Who is in what, and how far each group is from where it was */
    const was = docOf(p)
    const moved = () => {
      const { nodes, groups } = docOf(p)
      assert.deepEqual(
        Object.values(nodes).map((n) => n.group),
        Object.values(was.nodes).map((n) => n.group),
      )
      return Object.values(was.groups).map((g) => [groups[g.id]!.box!.x - g.box!.x, groups[g.id]!.box!.y - g.box!.y])
    }
    await p.key('Escape')
    await p.key('Mod+A')
    await p.drag([370, 370], [370, 190])
    assert.deepEqual(moved(), Array(3).fill([0, -180]))
    // One box of each, moved a little: both stay where they belong.
    await p.key('Escape')
    await p.click([370, 190])
    await p.click([770, 190], 1, true)
    await p.drag([370, 190], [385, 200])
    assert.deepEqual(moved(), Array(3).fill([0, -180]))
  },
  'an outline around boxes that stay in their own zones': async (p) => {
    const { more, name, tool, look } = from(p)
    for (const [label, x] of [
      ['Zone A', 300],
      ['Zone B', 700],
    ] as const) {
      await more('newArea')
      await p.drag([x, 250], [x + 300, 650])
      await name(label)
      await tool('rect', [x + 60, 330], [x + 220, 400])
      await tool('rect', [x + 60, 500], [x + 220, 570])
    }
    await p.click([370, 340])
    await p.click([770, 340], 1, true)
    await p.key('Mod+G')
    await name('Scaling group', '2 to 6')
    await look('line', 'dashed')
    await look('stroke', 'green')
    const { nodes, groups } = docOf(p)
    const outline = Object.values(groups).find((g) => g.around)!
    assert.deepEqual([outline.label, outline.note], ['Scaling group', '2 to 6'])
    assert.equal(new Set(outline.around!.map((id) => nodes[id]!.group)).size, 2)
    // An arrow can end at it, its line moves everything in it, and a copy goes around copies.
    await tool('arrow', [440, 535], [560, 410])
    assert.equal(Object.values(docOf(p).edges)[0]!.to, outline.id)
    await p.drag([640, 320], [640, 345])
    const moved = docOf(p)
    for (const id of outline.around!) assert.deepEqual([moved.nodes[id]!.y - nodes[id]!.y, moved.nodes[id]!.group], [25, nodes[id]!.group])
    await p.press('#panel [data-action="duplicate"]')
    const all = Object.values(docOf(p).groups).filter((g) => g.around)
    assert.deepEqual([all.length, new Set(all.flatMap((g) => g.around!)).size], [2, 4])
  },
  'a copy of everything, with its group and the arrow to it': async (p) => {
    const { tool, name } = from(p)
    await tool('rect', [550, 250], [680, 320])
    await tool('rect', [550, 380], [680, 450])
    await p.key('Mod+A')
    await p.key('Mod+G')
    await name('Kitchen')
    await tool('rect', [200, 300], [330, 370])
    await tool('arrow', [320, 335], [528, 350])
    await p.key('Escape')
    await p.key('Escape')
    await p.click([215, 312])
    await p.press('#panel summary[data-glyph="sliders"]')
    await p.press('#panel [data-scale="large"]')
    await p.press('#panel summary[data-glyph="sliders"]')
    const before = docOf(p)
    assert.ok(before.groups[Object.values(before.edges)[0]!.to])
    await p.key('Mod+A')
    await p.key('Mod+D')
    const { nodes, groups, edges } = docOf(p)
    assert.deepEqual(
      [nodes, groups, edges].map((all) => Object.keys(all).length),
      [6, 2, 2],
    )
    const [old, copy] = [Object.values(nodes).slice(0, 3), Object.values(nodes).slice(3)]
    assert.deepEqual(
      copy.map((n) => [n.x - 24, n.y - 24]),
      old.map((n) => [n.x, n.y]),
    )
    assert.equal(copy.filter((n) => n.group === Object.keys(groups)[1]).length, 2)
    // One box alone stays in its group.
    await p.key('Escape')
    await p.click([560, 390])
    await p.key('Mod+D')
    assert.equal(Object.keys(docOf(p).groups).length, 2)
  },
  'a folded group, moved and copied with the boxes around it': async (p) => {
    const { tool, name } = from(p)
    for (const [label, x] of [
      ['Shop', 250],
      ['Kitchen', 750],
    ] as const) {
      for (const y of [300, 400]) await tool('rect', [x, y], [x + 300, y + 60])
      await p.key('Escape')
      await p.click([x + 12, 312])
      await p.click([x + 12, 412], 1, true)
      await p.key('Mod+G')
      await name(label)
    }
    await p.key('Escape')
    const [shop, kitchen] = Object.keys(docOf(p).groups)
    await p.click([240, 290])
    await p.key('Mod+Alt+BracketLeft')
    const { nodes: old, groups } = docOf(p)
    assert.deepEqual([groups[shop!]!.folded, groups[kitchen!]!.folded], [true, undefined])
    // Everything moves together, and what is not folded keeps its group too.
    await p.key('Mod+A')
    for (const key of ['ArrowDown', 'ArrowDown']) await p.key(key)
    const moved = docOf(p)
    assert.deepEqual(
      Object.values(moved.nodes).map((n) => n.group),
      Object.values(old).map((n) => n.group),
    )
    await p.key('Mod+A')
    await p.key('Mod+D')
    const { nodes, groups: all } = docOf(p)
    assert.equal(Object.keys(all).length, 4)
    const [was, copy] = [Object.values(nodes).slice(0, 4), Object.values(nodes).slice(4)]
    // The same distances between all boxes, so nothing overlaps when the copy is unfolded.
    const apart = (ns: typeof was) => ns.map((n) => [n.x - ns[0]!.x, n.y - ns[0]!.y])
    assert.deepEqual(apart(copy), apart(was))
  },
  'a figure with zones': async (p) => {
    const { tool, look, name } = from(p)
    await p.language('ko')
    await p.press('[data-structure="cloud"]')
    await p.press('#chat-close')
    await tool('rect', [300, 300], [440, 380])
    await p.press('#add-open')
    await p.press('#add [data-action="addFigure"]')
    await p.press('#figures button:nth-of-type(2)')
    const at = await placed(p)
    await name('Browser')
    const [[id, zone]] = [...zoneBoxes(docOf(p))] as [[string, { x: number; y: number; w: number; h: number }]]
    assert.ok(id)
    const figure = [...groupBoxes(docOf(p)).values()][0]!
    await p.click(at({ x: figure.x + 50, y: figure.y + 24 }))
    await p.press('#menu-open')
    await p.press('#menu [data-action="tidy"]')
    const title = at({ x: zone.x + 20, y: zone.y + 17 })
    await p.click(title)
    await p.key('Enter')
    await name('Users')
    await look('stroke', 'red')
    await look('fill', 'yellow')
    await look('weight', 1, 2, 3)
    await look('line', 'solid', 'dashed', 'dotted')
    await look('rough', 0, 1, 2)
    await look('corners', 'sharp', 'round')
    await p.press('#panel summary[data-glyph="sliders"]')
    await p.press('#opacity')
    await p.press('#panel summary[data-glyph="sliders"]')
    await p.drag(title, [title[0] + 40, title[1] + 40])
    await p.key('Delete')
  },
  'a Venn diagram': async (p) => {
    const { tool, name } = from(p)
    await p.language('zh')
    await p.press('[data-structure="free"]')
    await p.press('#chat-close')
    await tool('rect', [200, 200], [300, 260])
    await p.press('#add-open')
    await p.press('#add [data-action="addFigure"]')
    await p.press('#figures button:nth-of-type(8)')
    const at = await placed(p)
    await name('A')
    const { x, y, w, h } = boxOf(Object.values(docOf(p).nodes).at(-1)!)
    await tool('ellipse', at({ x: x + w / 2, y }), at({ x: x + w * 1.5, y: y + h }))
    await tool('rect', at({ x: x + w * 0.6, y: y + h * 0.4 }), at({ x: x + w * 0.9, y: y + h * 0.6 }))
    await p.drag(at({ x: x + w * 0.65, y: y + h * 0.42 }), at({ x: x + w * 1.2, y: y + h * 0.42 }))
    await p.click(at({ x: x + 40, y: y + h / 2 }))
    await p.press('#panel [data-action="duplicate"]')
  },
}

/** Fields of commands that only the AI needs, because a person reaches the same result in another way. */
const aiOnly: Record<string, string> = {
  'add_node.cell': 'A person puts the box where it should be',
  'add_node.zone': 'A person drops the box in the zone',
  'place_beside.anchor': 'A person drags the box',
  'place_beside.side': 'A person drags the box',
  'place_beside.overridePinned': 'Only the AI is kept from moving what a person placed',
  'update_node.overridePinned': 'Only the AI is kept from moving what a person placed',
  'connect.dashed': 'A person picks the line "dashed"',
  'update_edge.dashed': 'A person picks the line "dashed"',
  'place_beside.id': 'A person drags the box',
  'add_section.side': 'A person drags the figure',
}

/** What the engine decides by itself */
const engine = ['meta.down', 'groups.down', 'nodes.set=bottom', 'edges.dashed']

/** What only the AI can do so far. Do not add to this: it is what was left when this check was written. */
const gaps = ['update_node.zone']

const [drawn, sent, first] = [new Set<string>(), new Set<string>(), new Set<string>()]

/** Every field of a schema with the values it can take, such as "groups.line=dashed" */
type Json = { type?: string; properties?: Record<string, Json>; additionalProperties?: Json; enum?: unknown[]; anyOf?: Json[]; items?: Json; const?: unknown }
const kindsOf = (at: string, { enum: values, const: only, anyOf, properties, additionalProperties, type }: Json): string[] => {
  if (anyOf) return anyOf.flatMap((s) => (s.type === 'null' ? [] : kindsOf(at, s)))
  if (values) return values.map((v) => `${at}=${String(v)}`)
  if (only !== undefined) return [`${at}=${String(only)}`]
  if (properties) return Object.entries(properties).flatMap(([key, s]) => kindsOf(at ? `${at}.${key}` : key, s))
  if (additionalProperties?.properties) return kindsOf(at, additionalProperties)
  return type === undefined && !at ? [] : [at]
}
const schemaOf = (schema: typeof docSchema) => schema.toJSONSchema({ io: 'input', unrepresentable: 'any' }) as Json
/** The same for what is really there */
const found = (value: unknown, known: string[], at: string, into: Set<string>) => {
  if (value === undefined || value === null) return
  if (known.includes(at)) return void into.add(at)
  if (typeof value !== 'object') return void into.add(`${at}=${value as string}`)
  for (const [key, v] of Object.entries(value)) found(v, known, `${at}.${key}`, into)
}
/** What can be styled differs by thing. The schema of the document accepts all of it everywhere, only to read old files. */
const looks = { nodes: [...lookKeys.shape, ...lookKeys.text], edges: lookKeys.edge, zones: lookKeys.shape } as Record<string, string[]>
const allLooks = Object.values(lookKeys).flat() as string[]
const inDocument = kindsOf('', schemaOf(docSchema)).filter((kind) => {
  const [, table, field] = /^(\w+)\.(\w+)/.exec(kind)!
  return !looks[table!] || !allLooks.includes(field!) || looks[table!]!.includes(field!)
})
const inCommands = (Object.keys(commands) as CommandName[]).flatMap((name) => Object.keys(commands[name].input.shape).map((field) => `${name}.${field}`))

let app: Awaited<ReturnType<typeof openApp>>
before(async () => skip || void (app = await openApp()))
after(() => app?.close())

void describe('by hand', { concurrency: 4, skip }, () => {
  for (const [name, way] of Object.entries(ways))
    test(name, { timeout: 20_000 }, async () => {
      const person = await app.person()
      await person.start(name.toLowerCase().replaceAll(/\W+/g, '-'))
      try {
        await way(person)
      } catch (error) {
        if (process.env['PICTURES']) await person.picture(`${process.env['PICTURES']}/${name}.png`)
        throw error
      }
      assert.deepEqual(person.problems, [])
      let doc: Doc = emptyDoc()
      for (const batch of person.did) {
        const empty = !Object.keys(doc.nodes).length && !Object.keys(doc.groups).length
        doc = execute(doc, batch, me)
        for (const { type, ...fields } of batch as (Command & Record<string, unknown>)[]) {
          sent.add(type)
          if (empty) first.add(type)
          for (const [key, value] of Object.entries(fields)) if (value !== undefined) sent.add(`${type}.${key}`)
        }
        found(doc.meta, inDocument, 'meta', drawn)
        for (const table of ['nodes', 'edges', 'groups', 'zones'] as const) for (const item of Object.values(doc[table])) found(item, inDocument, table, drawn)
      }
    })
})

test('a person can add an icon from a file', { skip }, async () => {
  const person = await app.person()
  await person.start('own-icon')
  await person.press('#add-open')
  await person.press('#add [data-action="newIcon"]')
  await person.choose('#icon-add', join(import.meta.dirname, '../logo.svg'))
  for (const until = Date.now() + 3000; !person.did.length && Date.now() < until; await sleep(20));
  assert.match(JSON.stringify(person.did), /"icon":"mine:logo-/)
})
test('a person can make everything that a document can hold', { skip }, () => {
  assert.deepEqual(
    inDocument.filter((kind) => !drawn.has(kind) && !engine.includes(kind) && !gaps.includes(kind)),
    [],
    'Add a way to do it by hand to the app, and then to this test',
  )
})
test('a person can use everything that the commands offer', { skip }, () => {
  // What is added can also be changed right after.
  const reached = (field: string) =>
    sent.has(field) ||
    sent.has(
      field
        .replace(/^add_(node|group)/, 'update_$1')
        .replace(/^add_section/, 'update_group')
        .replace(/^connect/, 'update_edge'),
    )
  assert.deepEqual(
    inCommands.filter((field) => !reached(field) && !aiOnly[field] && !gaps.includes(field)),
    [],
    'Add a way to do it by hand to the app, and then to this test',
  )
  assert.deepEqual(
    Object.keys(aiOnly).filter((field) => !inCommands.includes(field)),
    [],
    'These are gone',
  )
  assert.deepEqual(
    gaps.filter((gap) => reached(gap) || drawn.has(gap)),
    [],
    'A person can do this now, so take it out of gaps',
  )
})
test('a person can begin an empty diagram with each kind of thing', { skip }, () => {
  const missing = ['add_node', 'add_group'].filter((name) => !first.has(name)).map((name) => `${name} on an empty canvas`)
  assert.deepEqual(
    missing,
    gaps.filter((gap) => gap.endsWith('on an empty canvas')),
  )
})
