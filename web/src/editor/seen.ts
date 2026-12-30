import type { Point } from '../board/coordinates.ts'

// Where a picture can be seen, so that a press on a see-through part reaches
// what is underneath. Worked out from the drawn picture, once for each.

/** Cells along the longer side. */
const CELLS = 128
/** Out of 255. Anything fainter counts as see-through. */
const VISIBLE = 40

type Cells = { width: number; height: number; pixels: Uint8ClampedArray }
const known = new Map<string, Cells | null>()

function cellsOf(image: HTMLImageElement): Cells | null {
  const scale = CELLS / Math.max(image.naturalWidth, image.naturalHeight)
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')
  if (!context) return null
  context.drawImage(image, 0, 0, width, height)
  return { width, height, pixels: context.getImageData(0, 0, width, height).data }
}

/**
 * Whether anything shows at a point, or within `slop` of it, both as shares of
 * the picture. One that has not arrived yet counts as solid. `file` names it.
 */
export function isSeen(image: HTMLImageElement, file: string, at: Point, slop: Point): boolean {
  if (!image.complete || image.naturalWidth === 0) return true
  if (!known.has(file)) known.set(file, cellsOf(image))
  const cells = known.get(file)
  if (!cells) return true

  const { width, height, pixels } = cells
  const cell = (share: number, count: number) => Math.min(Math.max(Math.floor(share * count), 0), count - 1)
  for (let y = cell(at.y - slop.y, height); y <= cell(at.y + slop.y, height); y++) {
    for (let x = cell(at.x - slop.x, width); x <= cell(at.x + slop.x, width); x++) {
      if (pixels[(y * width + x) * 4 + 3]! > VISIBLE) return true
    }
  }
  return false
}
