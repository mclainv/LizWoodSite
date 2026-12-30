import type { Refused } from '../server/change-draft.ts'
import { LARGEST_PICTURE, LARGEST_VIDEO, NOT_A_PICTURE, NOT_FOR_A_GALLERY, PICTURES, TOO_LARGE, VIDEO, VIDEO_TOO_LARGE } from './accepted.ts'

// A picture or a video from Liz's computer or phone, looked at in the browser,
// which is fast enough for it. It is sent as it is (send.ts).

export type Chosen = {
  /** Made here, so that sending it again is harmless. */
  id: string
  kind: 'image' | 'video'
  file: File
  width: number
  height: number
  /** The `visible` column of the media table, or null if no part is see-through. */
  visible: string | null
}

/** Squares along the longer side of the map, and pixels along a side of each. */
const CELLS = 64
const FINE = 4
/** Out of 255. Anything fainter counts as see-through. */
const VISIBLE = 40

const IPHONE_PHOTO = 'That is an iPhone photo (HEIC), which not every browser can show. Add it from the iPhone, or save it as a JPEG first.'
const NOT_MP4 = 'The Gallery takes video as MP4 only, and iPhones record in another form (MOV). The developer can turn it into one.'

/** `videos`: whether it may be one, as only a Gallery can hold. */
export async function lookAt(file: File, { videos }: { videos: boolean }): Promise<Chosen | Refused> {
  if (/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) return { refused: IPHONE_PHOTO }
  if (videos && file.type.startsWith('video/')) return lookAtVideo(file)
  if (!Object.hasOwn(PICTURES, file.type)) return { refused: videos ? NOT_FOR_A_GALLERY : NOT_A_PICTURE }
  if (file.size > LARGEST_PICTURE) return { refused: TOO_LARGE }
  const address = URL.createObjectURL(file)
  try {
    const image = await opened(address)
    // Turned the way it is shown, as a phone's photos often aren't in the file.
    const { naturalWidth: width, naturalHeight: height } = image
    return { id: crypto.randomUUID(), kind: 'image', file, width, height, visible: file.type === 'image/jpeg' ? null : seenIn(image) }
  } catch {
    return { refused: 'That file could not be opened as a picture.' }
  } finally {
    URL.revokeObjectURL(address)
  }
}

async function lookAtVideo(file: File): Promise<Chosen | Refused> {
  if (file.type !== VIDEO) return { refused: NOT_MP4 }
  if (file.size > LARGEST_VIDEO) return { refused: VIDEO_TOO_LARGE }
  const address = URL.createObjectURL(file)
  const video = document.createElement('video')
  try {
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve
      video.onerror = reject
      video.preload = 'metadata'
      video.src = address
    })
    const { videoWidth: width, videoHeight: height } = video
    // Sound alone has no size, and neither has a kind of video this browser can't show.
    if (!width || !height) throw new Error('No picture.')
    return { id: crypto.randomUUID(), kind: 'video', file, width, height, visible: null }
  } catch {
    return { refused: 'That file could not be opened as a video.' }
  } finally {
    video.removeAttribute('src')
    URL.revokeObjectURL(address)
  }
}

function opened(address: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Not a picture.'))
    image.src = address
  })
}

function seenIn(image: HTMLImageElement): string | null {
  const scale = CELLS / Math.max(image.naturalWidth, image.naturalHeight)
  const across = Math.max(1, Math.round(image.naturalWidth * scale))
  const down = Math.max(1, Math.round(image.naturalHeight * scale))
  const [width, height] = [across * FINE, down * FINE]
  const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')
  if (!context) return null
  context.drawImage(image, 0, 0, width, height)
  return mapOf(context.getImageData(0, 0, width, height).data, across, down, FINE)
}

/** From pixels, `fine` to a side of each square: the form is in migrations/0003_visible.sql. */
export function mapOf(pixels: Uint8ClampedArray, w: number, h: number, fine: number): string | null {
  const bytes = new Uint8Array(Math.ceil((w * h) / 8))
  const seen = new Set<number>()
  for (let pixel = 0; pixel * 4 < pixels.length; pixel++) {
    if (pixels[pixel * 4 + 3]! <= VISIBLE) continue
    const [x, y] = [pixel % (w * fine), Math.floor(pixel / (w * fine))]
    seen.add(Math.floor(y / fine) * w + Math.floor(x / fine))
  }
  if (seen.size === w * h) return null
  for (const cell of seen) bytes[cell >> 3]! |= 128 >> (cell & 7)
  return JSON.stringify({ w, h, cells: btoa(String.fromCharCode(...bytes)) })
}
