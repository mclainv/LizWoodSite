import type { Picture } from './board.ts'

/** Address on this site of a file in the media bucket. */
export function mediaPath(key: string): string {
  return `/media/${key.split('/').map(encodeURIComponent).join('/')}`
}

/**
 * The widths pictures are sent in. Cloudflare makes each one when it is first
 * asked for, and 5,000 a month are free, so the list is short and fixed.
 */
const WIDTHS = [120, 240, 480, 960, 1920]
// Once the free ones are used up, onerror=redirect sends the original instead of an error.
const OPTIONS = 'quality=75,format=auto,onerror=redirect'

/**
 * What an <img> or a <source> needs for the browser to fetch a picture in the
 * smallest width that is still sharp. `sizes` is how wide it is drawn, in CSS.
 */
export function sized({ file, width, height }: Picture, sizes: string) {
  const address = (wanted: number) => `/cdn-cgi/image/width=${wanted},${OPTIONS}${mediaPath(file)}`
  const enough = WIDTHS.findIndex((wanted) => wanted >= width)
  const offered = enough === -1 ? WIDTHS : WIDTHS.slice(0, enough + 1)
  return {
    // Its proportions, so that its place is kept until it arrives.
    width,
    height,
    sizes,
    srcSet: offered.map((wanted) => `${address(wanted)} ${Math.min(wanted, width)}w`).join(', '),
    // For browsers that don't know srcset. Last, because some start loading as soon as they have it.
    src: address(Math.min(960, offered.at(-1)!)),
  }
}
