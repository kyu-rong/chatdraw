import { buildScene, toSvg, type Doc } from '@chatdraw/core'
import { drawScene, iconUrl } from '../canvas/renderer.ts'
import { titleOf } from '../shared/i18n.ts'

function download(blob: Blob, title: string, extension: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${title}.${extension}`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export function savePng(doc: Doc) {
  const scene = buildScene(doc)
  const [pad, scale, b] = [24, 2, scene.bounds]
  const canvas = document.createElement('canvas')
  const size = { w: b.w + pad * 2, h: b.h + pad * 2 }
  canvas.width = size.w * scale
  canvas.height = size.h * scale
  drawScene(canvas.getContext('2d')!, scene, { x: b.x - pad, y: b.y - pad, zoom: 1 }, size, scale, () => {})
  canvas.toBlob((blob) => blob && download(blob, titleOf(doc.meta.title), 'png'))
}
export async function saveSvg(doc: Doc) {
  const scene = buildScene(doc)
  const used = [...new Set(scene.shapes.flatMap((s) => s.prims.flatMap((p) => (p.kind === 'icon' ? iconUrl(p.icon, p.ink) : []))))]
  const data = new Map(await Promise.all(used.map(async (url) => [url, `data:image/svg+xml,${encodeURIComponent(await (await fetch(url)).text())}`] as const)))
  download(new Blob([toSvg(scene, (id, ink) => data.get(iconUrl(id, ink)))], { type: 'image/svg+xml' }), titleOf(doc.meta.title), 'svg')
}
