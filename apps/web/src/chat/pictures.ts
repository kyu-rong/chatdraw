import { MAX_IMAGE_LENGTH } from '@chatdraw/core'

/** The size up to which AI models look at a picture without shrinking it themselves */
const MAX_SIDE = 1568

/** Turns any picture the browser can open into a JPEG small enough to send, as a data URL. */
export async function shrink(file: Blob) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const pen = canvas.getContext('2d')!
  // JPEG has no transparency, and black lines would vanish on its black background.
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  for (const quality of [0.85, 0.5, 0.2]) {
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.length <= MAX_IMAGE_LENGTH) return url
  }
  throw new Error('The picture is too large')
}
