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
export const room = location.pathname.split('/')[2] || 'untitled'
/** 그림이 가진 원본을 먼저 찾도록 주소에 그림 이름을 넣는다. */
export const iconUrl = (id: string) => `/icons/${room}/${encodeURIComponent(id)}`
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
  const { opacity = 1, turned } = shape
  if (opacity !== 1 || turned) ctx.save()
  ctx.globalAlpha *= opacity
  if (turned) {
    ctx.translate(turned.cx, turned.cy)
    ctx.rotate((turned.angle * Math.PI) / 180)
    ctx.translate(-turned.cx, -turned.cy)
  }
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
  if (opacity !== 1 || turned) ctx.restore()
  else ctx.translate(-shape.x, -shape.y)
}

/** 전환 중인 도형을 제자리에서 얼마나 벗어나, 얼마나 옅게, 얼마나 작게 그릴지 정한다. */
export interface Pose {
  dx: number
  dy: number
  alpha: number
  scale: number
  /** 바뀌기 전 모습. 새 모습과 겹쳐 그려 자연스럽게 넘어간다. */
  old?: { shape: Shape; alpha: number }
}

/** 화면에 보이는 도형만 그린다. 그린 개수를 돌려준다. */
export function drawScene(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  camera: Camera,
  size: { w: number; h: number },
  scale: number,
  onLoad: () => void,
  poseOf?: (shape: Shape) => Pose | undefined,
  leaving: { shape: Shape; alpha: number }[] = [],
) {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = scene.theme.color.paper
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  const k = camera.zoom * scale
  ctx.setTransform(k, 0, 0, k, -camera.x * k, -camera.y * k)
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.textBaseline = 'middle'
  const view = { x: camera.x, y: camera.y, w: size.w / camera.zoom, h: size.h / camera.zoom }
  let count = 0
  const { family } = scene.theme.font
  for (const { shape, alpha } of leaving) {
    ctx.globalAlpha = alpha
    drawShape(ctx, shape, family, onLoad)
  }
  ctx.globalAlpha = 1
  for (const shape of scene.shapes) {
    const pose = poseOf?.(shape)
    if (!pose) {
      if (!visible(shape.bounds, view)) continue
      drawShape(ctx, shape, family, onLoad)
      count++
      continue
    }
    const { x, y, w, h } = shape.bounds
    ctx.save()
    ctx.translate(pose.dx, pose.dy)
    if (pose.old) {
      ctx.globalAlpha = pose.old.alpha
      ctx.translate(shape.x - pose.old.shape.x, shape.y - pose.old.shape.y)
      drawShape(ctx, pose.old.shape, family, onLoad)
      ctx.translate(pose.old.shape.x - shape.x, pose.old.shape.y - shape.y)
    }
    ctx.globalAlpha = pose.alpha
    ctx.translate((x + w / 2) * (1 - pose.scale), (y + h / 2) * (1 - pose.scale))
    ctx.scale(pose.scale, pose.scale)
    drawShape(ctx, shape, family, onLoad)
    ctx.restore()
    count++
  }
  return count
}
