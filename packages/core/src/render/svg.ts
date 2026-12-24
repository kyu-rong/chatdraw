import type { Prim, Scene } from './scene.ts'

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** iconHref는 아이콘 id를 이미지 주소(data URI 등)로 바꾼다. */
export function toSvg(scene: Scene, iconHref: (icon: string) => string | undefined): string {
  const pad = 24
  const { x, y, w, h } = scene.bounds
  const draw = (p: Prim): string => {
    if (p.kind === 'path') {
      return `<path d="${p.d}" fill="${p.fill ?? 'none'}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.width}" stroke-linecap="round" stroke-linejoin="round"` : ''}${p.dash ? ` stroke-dasharray="${p.dash.join(' ')}"` : ''}/>`
    }
    if (p.kind === 'text') {
      return `<text x="${p.x}" y="${p.y}" font-size="${p.size}" font-weight="${p.weight}" fill="${p.color}" text-anchor="${p.align}" dominant-baseline="central">${escape(p.text)}</text>`
    }
    const href = iconHref(p.icon)
    return href ? `<image x="${p.x}" y="${p.y}" width="${p.size}" height="${p.size}" href="${escape(href)}"/>` : ''
  }
  const body = scene.shapes
    .map(
      (s) =>
        `<g transform="${s.turned ? `rotate(${s.turned.angle} ${s.turned.cx} ${s.turned.cy}) ` : ''}translate(${s.x} ${s.y})"${s.opacity === undefined ? '' : ` opacity="${s.opacity}"`}>${s.prims.map(draw).join('')}</g>`,
    )
    .join('\n')
  const box = `${x - pad} ${y - pad} ${w + pad * 2} ${h + pad * 2}`
  // ponytail: 글꼴은 이름만 참조한다. 어디서나 똑같이 보여야 하면 글꼴을 내장한다.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${w + pad * 2}" height="${h + pad * 2}" font-family="${escape(scene.theme.font.family)}">
<rect x="${x - pad}" y="${y - pad}" width="100%" height="100%" fill="${scene.theme.color.paper}"/>
${body}
</svg>`
}
