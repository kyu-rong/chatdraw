import type { Box, Prim, Scene, Shape } from '@any-draw/core'

export interface Camera {
  x: number
  y: number
  zoom: number
}

/** 경로 해석은 비싸므로 prim 하나에 한 번만 한다. prim이 버려지면 캐시도 함께 사라진다. */
const paths = new WeakMap<Prim, Path2D>()
export const pathOf = (prim: Prim & { kind: 'path' }) => {
  let path = paths.get(prim)
  if (!path) paths.set(prim, (path = new Path2D(prim.d)))
  return path
}

const images = new Map<string, HTMLImageElement>()
export const iconUrl = (id: string) => `/icons/${id.replace(':', '/')}.svg`
function imageOf(icon: string, onLoad: () => void) {
  let image = images.get(icon)
  if (!image) {
    images.set(icon, (image = new Image()))
    image.onload = onLoad
    image.src = iconUrl(icon)
  }
  return image.complete && image.naturalWidth ? image : undefined
}

const visible = (b: Box, view: Box) => b.x < view.x + view.w && b.x + b.w > view.x && b.y < view.y + view.h && b.y + b.h > view.y

function drawShape(ctx: CanvasRenderingContext2D, shape: Shape, family: string, onLoad: () => void) {
  ctx.translate(shape.x, shape.y)
  for (const prim of shape.prims) {
    if (prim.kind === 'path') {
      const path = pathOf(prim)
      if (prim.fill) {
        ctx.fillStyle = prim.fill
        ctx.fill(path)
      }
      if (prim.stroke) {
        ctx.strokeStyle = prim.stroke
        ctx.lineWidth = prim.width ?? 1
        ctx.setLineDash(prim.dash ?? [])
        ctx.stroke(path)
      }
    } else if (prim.kind === 'text') {
      ctx.font = `${prim.weight} ${prim.size}px ${family}`
      ctx.fillStyle = prim.color
      ctx.textAlign = prim.align === 'middle' ? 'center' : 'left'
      ctx.fillText(prim.text, prim.x, prim.y)
    } else {
      const image = imageOf(prim.icon, onLoad)
      if (image) {
        const scale = prim.size / Math.max(image.naturalWidth, image.naturalHeight)
        const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale]
        ctx.drawImage(image, prim.x + (prim.size - w) / 2, prim.y + (prim.size - h) / 2, w, h)
      }
    }
  }
  ctx.translate(-shape.x, -shape.y)
}

/** 화면에 보이는 도형만 그린다. 그린 개수를 돌려준다. */
export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene, camera: Camera, size: { w: number; h: number }, scale: number, onLoad: () => void) {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = scene.theme.color.paper
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  const k = camera.zoom * scale
  ctx.setTransform(k, 0, 0, k, -camera.x * k, -camera.y * k)
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.textBaseline = 'middle'
  const view = { x: camera.x, y: camera.y, w: size.w / camera.zoom, h: size.h / camera.zoom }
  let count = 0
  for (const shape of scene.shapes) {
    if (!visible(shape.bounds, view)) continue
    drawShape(ctx, shape, scene.theme.font.family, onLoad)
    count++
  }
  return count
}
