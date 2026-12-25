import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Session, buildScene, emptyDoc, inked, mix, paletteOf, themes, type Prim } from '../src/index.ts'
import { me } from './helpers.ts'

const channel = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
const luminance = (hex: string) => [1, 3, 5].reduce((sum, i, k) => sum + channel(parseInt(hex.slice(i, i + 2), 16)) * [0.2126, 0.7152, 0.0722][k]!, 0)
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x! + 0.05) / (y! + 0.05)
}

const draw = (theme: string) => {
  const s = new Session(emptyDoc({ theme }))
  s.submit(me, [
    { type: 'add_group', id: 'g', label: 'One group', icon: 'logos:aws' },
    ...['none', 'red', 'green', 'blue', 'yellow', '#ffffff', '#101010'].map(
      (fill, i) =>
        ({
          type: 'draw_node',
          id: `n${i}`,
          label: 'Order intake server',
          note: 'Order Service',
          icon: 'logos:github-icon',
          x: i * 240,
          y: 0,
          w: 176,
          h: 72,
          ...(i && { fill }),
          ...(i < 3 && { group: 'g' }),
        }) as never,
    ),
    { type: 'connect', id: 'e', from: 'n0', to: 'n1', label: 'Order' },
  ])
  return buildScene(s.doc)
}

test('text is readable in every theme, and shapes keep their position and size', () => {
  const base = draw('clean').shapes.map((s) => [s.id, s.kind === 'edge' ? s.points : s.bounds])
  for (const id of Object.keys(themes)) {
    const { shapes, theme } = draw(id)
    assert.deepEqual(
      shapes.map((s) => [s.id, s.kind === 'edge' ? s.points : s.bounds]),
      base,
      id,
    )
    for (const shape of shapes.filter((s) => s.kind !== 'edge')) {
      const back = shape.prims.find((p): p is Prim & { kind: 'path' } => p.kind === 'path' && Boolean(p.fill))?.fill ?? theme.color.paper
      for (const p of shape.prims) {
        if (p.kind !== 'text') continue
        const color = p.color.length === 9 ? mix(back, p.color.slice(0, 7), 0.8) : p.color
        assert.ok(contrast(color, back) >= 4, `${id} ${shape.id} ${p.text}: ${color} on ${back} = ${contrast(color, back).toFixed(1)}`)
      }
    }
    for (const [name, stroke] of Object.entries(paletteOf(theme).strokes)) assert.ok(contrast(stroke, theme.color.paper) >= 3, `${id} ${name}`)
  }
})

test('a black logo is painted only on a dark background', () => {
  const inkOf = (theme: string, id: string) =>
    draw(theme)
      .shapes.find((s) => s.id === id)!
      .prims.find((p) => p.kind === 'icon')!.ink
  assert.equal(inkOf('clean', 'n0'), undefined)
  assert.equal(inkOf('night', 'n0'), themes['night']!.color.ink)
  assert.equal(inkOf('night', 'n5'), undefined)

  assert.equal(inked('<svg><path d="M0 0"/></svg>', '#eeeeee'), '<svg fill="#eeeeee"><path d="M0 0"/></svg>')
  assert.equal(inked('<svg fill="none"><path stroke="#1c1c1c"/></svg>', '#eeeeee'), '<svg fill="none"><path stroke="#eeeeee"/></svg>')
  for (const kept of [
    '<svg><path fill="#000"/><path fill="#fff"/></svg>',
    '<svg><path fill="red"/></svg>',
    '<svg><linearGradient id="abc"><stop stop-color="#f00"/></linearGradient><path fill="url(#abc)"/></svg>',
  ])
    assert.equal(inked(kept, '#eeeeee'), kept)
})
