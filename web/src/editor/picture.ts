import type { Refused } from '../server/change-draft.ts'
import type { Uploaded } from '../server/upload.ts'
import { LARGEST_PICTURE, NOT_A_PICTURE, PICTURES, TOO_LARGE } from './accepted.ts'

// A picture from Liz's computer or phone: looked at in the browser, which is
// fast enough for it, and sent as it is.

export type Chosen = {
  /** Made here, so that sending it again is harmless. */
  id: string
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

export async function lookAt(file: File): Promise<Chosen | Refused> {
  if (/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) return { refused: IPHONE_PHOTO }
  if (!Object.hasOwn(PICTURES, file.type)) return { refused: NOT_A_PICTURE }
  if (file.size > LARGEST_PICTURE) return { refused: TOO_LARGE }
  const address = URL.createObjectURL(file)
  try {
    const image = await opened(address)
    // Turned the way it is shown, as a phone's photos often aren't in the file.
    const { naturalWidth: width, naturalHeight: height } = image
    return { id: crypto.randomUUID(), file, width, height, visible: file.type === 'image/jpeg' ? null : seenIn(image) }
  } catch {
    return { refused: 'That file could not be opened as a picture.' }
  } finally {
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

/** `onShare` hears how much of it has gone, from 0 to 1. Throws if it did not arrive. */
export function send({ id, file, width, height, visible }: Chosen, onShare: (share: number) => void): Promise<Uploaded | Refused> {
  const about = new URLSearchParams({ name: file.name, width: String(width), height: String(height), ...(visible && { visible }) })
  return new Promise((resolve, reject) => {
    const lost = () => reject(new Error('It did not arrive.'))
    // fetch() can't say how far it is.
    const request = new XMLHttpRequest()
    request.open('PUT', `/edit/files/${id}?${about}`)
    request.setRequestHeader('content-type', file.type)
    request.responseType = 'json'
    request.upload.onprogress = ({ loaded, total }) => onShare(loaded / total)
    request.onerror = lost
    request.onload = () => {
      const answer = request.response as Uploaded | Refused | null
      if (request.status === 200 && answer && ('file' in answer || 'refused' in answer)) resolve(answer)
      else lost()
    }
    request.send(file)
  })
}
