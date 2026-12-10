// Client-side photo prep: shrink to 800 px on the long edge and encode WebP,
// stepping quality down until it is under the target size.

export interface PreparedPhoto {
  blob: Blob
  ext: 'webp' | 'jpg'
  width: number
  height: number
}

const MAX_EDGE = 800
const TARGET_BYTES = 150_000
const QUALITIES = [0.8, 0.72, 0.64, 0.56, 0.5]

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    // Some browsers can show formats createImageBitmap can't decode (e.g. HEIC in Safari).
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))

export async function preparePhoto(file: Blob): Promise<PreparedPhoto> {
  const src = await decode(file)
  const w0 = 'naturalWidth' in src ? src.naturalWidth : src.width
  const h0 = 'naturalHeight' in src ? src.naturalHeight : src.height
  const scale = Math.min(1, MAX_EDGE / Math.max(w0, h0))
  const width = Math.round(w0 * scale)
  const height = Math.round(h0 * scale)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, 0, 0, width, height)
  if ('close' in src) src.close()

  let best: Blob | null = null
  for (const q of QUALITIES) {
    const blob = await toBlob(canvas, 'image/webp', q)
    // Browsers that can't encode WebP silently return PNG; fall back to JPEG.
    if (!blob || blob.type !== 'image/webp') {
      best = null
      break
    }
    best = blob
    if (blob.size <= TARGET_BYTES) break
  }
  if (best) return { blob: best, ext: 'webp', width, height }

  let jpeg: Blob | null = null
  for (const q of QUALITIES) {
    jpeg = await toBlob(canvas, 'image/jpeg', q)
    if (jpeg && jpeg.size <= TARGET_BYTES) break
  }
  if (!jpeg) throw new Error('Could not encode the photo')
  return { blob: jpeg, ext: 'jpg', width, height }
}
