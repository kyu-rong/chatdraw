import type { Prim, Scene } from './scene.ts'

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** Size of one grid cell */
export const GRID = 20

/** iconHref turns an icon id into an image address (such as a data URI). If ink is given, a black logo must be painted with that color (inked). styles is CSS to put in the file, such as its fonts. */
export function toSvg(scene: Scene, iconHref: (icon: string, ink?: string) => string | undefined, styles = ''): string {
  const pad = 24
  const { x, y, w, h } = scene.bounds
  const draw = (p: Prim): string => {
    if (p.kind === 'path') {
      return `<path d="${p.d}" fill="${p.fill ?? 'none'}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.width}" stroke-linecap="round" stroke-linejoin="round"` : ''}${p.dash ? ` stroke-dasharray="${p.dash.join(' ')}"` : ''}/>`
    }
    if (p.kind === 'text') {
      return `<text x="${p.x}" y="${p.y}" font-size="${p.size}" font-weight="${p.weight}" fill="${p.color}" text-anchor="${p.align}" dominant-baseline="central">${escape(p.text)}</text>`
    }
    const href = iconHref(p.icon, p.ink)
    return href ? `<image x="${p.x}" y="${p.y}" width="${p.size}" height="${p.size}" href="${escape(href)}"/>` : ''
  }
  const body = scene.shapes
    .map(
      (s) =>
        `<g transform="${s.turned ? `rotate(${s.turned.angle} ${s.turned.cx} ${s.turned.cy}) ` : ''}translate(${s.x} ${s.y})"${s.opacity === undefined ? '' : ` opacity="${s.opacity}"`}>${s.prims.map(draw).join('')}</g>`,
    )
    .join('\n')
  const box = `${x - pad} ${y - pad} ${w + pad * 2} ${h + pad * 2}`
  const { paper, grid } = scene.theme.color
  const back = (fill: string) => `<rect x="${x - pad}" y="${y - pad}" width="100%" height="100%" fill="${fill}"/>`
  // Inside a page it gets smaller on a narrow screen, but never larger than its own size.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${w + pad * 2}" height="${h + pad * 2}" style="max-width:100%;height:auto" font-family="${escape(scene.theme.font.family)}">${styles && `<style>${styles}</style>`}
${back(paper)}${grid ? `<defs><pattern id="grid" width="${GRID}" height="${GRID}" patternUnits="userSpaceOnUse"><path d="M${GRID} 0H0V${GRID}" fill="none" stroke="${grid}"/></pattern></defs>${back('url(#grid)')}` : ''}
${body}
</svg>`
}
