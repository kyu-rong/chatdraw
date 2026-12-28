import { buildScene, pickedScene, toSvg, type Doc, type Scene } from '@chatdraw/core'
import { drawScene, iconUrl } from '../canvas/renderer.ts'
import { titleOf } from '../shared/i18n.ts'

function download(blob: Blob, title: string, extension: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${title}.${extension}`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
/** What to draw and the name of the file. With picked, only those and what is inside them. */
function exported(doc: Doc, picked?: ReadonlySet<string>) {
  const [only, more] = picked ?? []
  const name = (only && !more && (doc.groups[only] ?? doc.nodes[only])?.label) || titleOf(doc.meta.title)
  return { scene: picked ? pickedScene(doc, picked) : buildScene(doc), name }
}
export function savePng(doc: Doc, picked?: ReadonlySet<string>) {
  const { scene, name } = exported(doc, picked)
  const [pad, scale, b] = [24, 2, scene.bounds]
  const canvas = document.createElement('canvas')
  const size = { w: b.w + pad * 2, h: b.h + pad * 2 }
  canvas.width = size.w * scale
  canvas.height = size.h * scale
  drawScene(canvas.getContext('2d')!, scene, { x: b.x - pad, y: b.y - pad, zoom: 1 }, size, scale, () => {})
  canvas.toBlob((blob) => blob && download(blob, name, 'png'))
}
const dataUrl = async (url: string) => {
  const reader = new FileReader()
  reader.readAsDataURL(await (await fetch(url)).blob())
  await new Promise((done, fail) => ((reader.onload = done), (reader.onerror = fail)))
  return reader.result as string
}
/** The font files that draw the text of a scene, as CSS, so the picture looks the same on a computer without these fonts. */
// ponytail: whole files, so the themes in D2Coding (not split by the package) make an SVG of a few MB. Subset it if that matters.
async function fontsOf({ shapes, theme }: Scene) {
  const texts = Map.groupBy(
    shapes.flatMap((s) => s.prims.filter((p) => p.kind === 'text')),
    (p) => p.weight,
  )
  const faces = await Promise.all([...texts].map(([weight, prims]) => document.fonts.load(`${weight} 16px ${theme.font.family}`, prims.map((p) => p.text).join(''))))
  const keyOf = (...parts: string[]) =>
    parts
      .join('|')
      .replace(/["'\s]/g, '')
      .toLowerCase()
  const used = new Set(faces.flat().map((f) => keyOf(f.family, f.weight, f.unicodeRange)))
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].flatMap((rule) => (rule instanceof CSSFontFaceRule ? [{ style: rule.style, base: sheet.href ?? location.href }] : [])))
  const css = rules.map(async ({ style, base }) => {
    const [family, weight, range] = ['font-family', 'font-weight', 'unicode-range'].map((name) => style.getPropertyValue(name)) as [string, string, string]
    if (!used.has(keyOf(family, weight || 'normal', range || 'U+0-10FFFF'))) return ''
    const [, url] = style.getPropertyValue('src').match(/url\("?([^")]+)/)!
    return `@font-face{font-family:${family};font-weight:${weight};${range && `unicode-range:${range};`}src:url(${await dataUrl(new URL(url!, base).href)})}`
  })
  return (await Promise.all(css)).join('')
}
/** The scene as an SVG that carries its own pictures, because an SVG file or image cannot load others. */
export async function svgOf(scene: Scene, styles?: string) {
  const used = [...new Set(scene.shapes.flatMap((s) => s.prims.flatMap((p) => (p.kind === 'icon' ? iconUrl(p.icon, p.ink) : []))))]
  const data = new Map(await Promise.all(used.map(async (url) => [url, `data:image/svg+xml,${encodeURIComponent(await (await fetch(url)).text())}`] as const)))
  return toSvg(scene, (id, ink) => data.get(iconUrl(id, ink)), styles)
}
export async function saveSvg(doc: Doc, picked?: ReadonlySet<string>) {
  const { scene, name } = exported(doc, picked)
  download(new Blob([await svgOf(scene, await fontsOf(scene))], { type: 'image/svg+xml' }), name, 'svg')
}
