import { GRID, type Box, type Part, type Prim, type Scene, type Shape } from '@any-draw/core'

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

const pen = document.createElement('canvas').getContext('2d')!
pen.textBaseline = 'middle'
export type Words = Prim & { kind: 'text' }
/** 실제로 그려지는 글자의 폭, 그리고 prim의 y에서 글자의 기준선까지의 거리와 기준선 위아래의 높이 */
export function measure({ size, weight, text }: Pick<Words, 'size' | 'weight' | 'text'>, family: string) {
  pen.font = `${weight} ${size}px ${family}`
  const { width, fontBoundingBoxAscent, fontBoundingBoxDescent, alphabeticBaseline } = pen.measureText(text)
  return { w: width, base: -alphabeticBaseline, up: fontBoundingBoxAscent - alphabeticBaseline, down: fontBoundingBoxDescent + alphabeticBaseline }
}
/** 지금 입력창에서 고치고 있는 글자. 입력창이 대신 보여 주므로 캔버스에는 그리지 않는다. */
export interface Writing {
  id: string
  part: Part
}

const images = new Map<string, HTMLImageElement>()
export const room = location.pathname.split('/')[2] || 'untitled'
/** 그림이 가진 원본을 먼저 찾도록 주소에 그림 이름을 넣는다. */
export const iconUrl = (id: string, ink?: string) => `/icons/${room}/${encodeURIComponent(id)}${ink ? `?ink=${ink.slice(1)}` : ''}`
function imageOf({ icon, ink }: Prim & { kind: 'icon' }, onLoad: () => void) {
  const url = iconUrl(icon, ink)
  let image = images.get(url)
  if (!image) {
    images.set(url, (image = new Image()))
    image.onload = onLoad
    image.src = url
  }
  return image.complete && image.naturalWidth ? image : undefined
}

const visible = (b: Box, view: Box) => b.x < view.x + view.w && b.x + b.w > view.x && b.y < view.y + view.h && b.y + b.h > view.y

function drawShape(ctx: CanvasRenderingContext2D, shape: Shape, family: string, onLoad: () => void, writing?: Writing) {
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
      if (writing?.id === shape.id && writing.part === prim.part) continue
      ctx.font = `${prim.weight} ${prim.size}px ${family}`
      ctx.fillStyle = prim.color
      ctx.textAlign = prim.align === 'middle' ? 'center' : 'left'
      ctx.fillText(prim.text, prim.x, prim.y)
    } else {
      const image = imageOf(prim, onLoad)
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

/** 바탕의 모눈. 멀리서 보면 촘촘해지므로 칸을 다섯 배씩 키운다. */
function drawGrid(ctx: CanvasRenderingContext2D, color: string, zoom: number, { x, y, w, h }: Box) {
  let step = GRID
  while (step * zoom < 10) step *= 5
  ctx.beginPath()
  for (let at = Math.ceil(x / step) * step; at < x + w; at += step) (ctx.moveTo(at, y), ctx.lineTo(at, y + h))
  for (let at = Math.ceil(y / step) * step; at < y + h; at += step) (ctx.moveTo(x, at), ctx.lineTo(x + w, at))
  ctx.strokeStyle = color
  ctx.lineWidth = 1 / zoom
  ctx.setLineDash([])
  ctx.stroke()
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
  writing?: Writing,
) {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = scene.theme.color.paper
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  const k = camera.zoom * scale
  ctx.setTransform(k, 0, 0, k, -camera.x * k, -camera.y * k)
  const view = { x: camera.x, y: camera.y, w: size.w / camera.zoom, h: size.h / camera.zoom }
  if (scene.theme.color.grid) drawGrid(ctx, scene.theme.color.grid, camera.zoom, view)
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.textBaseline = 'middle'
  let count = 0
  const { family } = scene.theme.font
  for (const { shape, alpha } of leaving) {
    ctx.globalAlpha = alpha
    drawShape(ctx, shape, family, onLoad, writing)
  }
  ctx.globalAlpha = 1
  for (const shape of scene.shapes) {
    const pose = poseOf?.(shape)
    if (!pose) {
      if (!visible(shape.bounds, view)) continue
      drawShape(ctx, shape, family, onLoad, writing)
      count++
      continue
    }
    const { x, y, w, h } = shape.bounds
    ctx.save()
    ctx.translate(pose.dx, pose.dy)
    if (pose.old) {
      ctx.globalAlpha = pose.old.alpha
      ctx.translate(shape.x - pose.old.shape.x, shape.y - pose.old.shape.y)
      drawShape(ctx, pose.old.shape, family, onLoad, writing)
      ctx.translate(pose.old.shape.x - shape.x, pose.old.shape.y - shape.y)
    }
    ctx.globalAlpha = pose.alpha
    ctx.translate((x + w / 2) * (1 - pose.scale), (y + h / 2) * (1 - pose.scale))
    ctx.scale(pose.scale, pose.scale)
    drawShape(ctx, shape, family, onLoad, writing)
    ctx.restore()
    count++
  }
  return count
}
