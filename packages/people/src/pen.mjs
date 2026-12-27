// The ink and the colors that everything is drawn with
export const INK = '#1c1c1c',
  SKIN = '#fff',
  W = 3
export const C = { blue: '#cfe0ff', yellow: '#ffe08a', green: '#c9e8d0', pink: '#ffcfc6', white: '#fff', violet: '#e0d6ff' }
export const line = (d, o = {}) =>
  `<path d="${d}" fill="${o.fill ?? 'none'}" stroke="${o.stroke ?? INK}" stroke-width="${o.w ?? W}"${o.cap ? ` stroke-linecap="${o.cap}"` : ''}${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${o.rule ? ' fill-rule="evenodd"' : ''}/>`
