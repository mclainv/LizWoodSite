// The pictures on a public page, and where each is in the window. Everything seen
// on this site is a picture, lettering included, so these are all there is to
// move. They are found as the pages already mark them: no page knows of this.

export type Picture = {
  /** What moves: an Item with its Pin, an entry of a Gallery, or the lettering itself. */
  element: HTMLElement
  content: HTMLImageElement | HTMLVideoElement
  /** An Item's, which is a button holding its picture. */
  pin: HTMLElement | null
  /** Paper comes off its Pin and falls. What is lettered or drawn on the paper fades. */
  paper: boolean
  /** The file it shows, whatever width it came in. */
  file: string
  /** What it shows, in words. None for a video. */
  words: string
  /** Its centre in the window, its size and its turn as drawn, and the upright box around it. */
  x: number
  y: number
  width: number
  height: number
  turn: number
  box: DOMRect
  /** From its centre to what it hangs by: its Pin, or else the middle of its top. */
  hangsBy: { x: number; y: number }
  stack: number
  /** On a Board, which piece it is, and the address of the page it opens. */
  id?: string
  opens?: string
  /** The first of a Project's Gallery. */
  first: boolean
  /** Unpinned, and on its way down already. */
  falling: boolean
}

const PIN = '[data-piece] > button'

/** The pictures of this page that are in view. */
export function picturesIn(page: Element): Picture[] {
  const pictures: Picture[] = []
  for (const content of page.querySelectorAll<HTMLImageElement | HTMLVideoElement>('img, video')) {
    if (content.closest(PIN)) continue // part of its Item
    const sheet = content.closest<HTMLElement>('[data-piece][data-kind="item"], [data-entry]')
    const element = sheet ?? content
    const box = element.getBoundingClientRect()
    if (!inView(box)) continue

    const { turn, width, height } = drawn(element)
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    const pin = sheet?.querySelector<HTMLElement>(':scope > button') ?? null
    const piece = content.closest<HTMLElement>('[data-piece]')
    const link = piece?.querySelector('a')
    pictures.push({
      element,
      content,
      pin,
      paper: sheet !== null,
      file: fileOf(content),
      words: content.getAttribute('alt') ?? '',
      x,
      y,
      width,
      height,
      turn,
      box,
      hangsBy: pin ? from({ x, y }, pin.getBoundingClientRect()) : topOf(turn, height),
      stack: stackOf(element),
      id: piece?.dataset.piece,
      opens: link ? decodeURI(link.pathname) : undefined,
      first: element.dataset.entry === '0',
      falling: element.inert,
    })
  }
  return pictures
}

/** The turn and size of an element as drawn, with what its ancestors add. */
export function drawn(element: Element) {
  let matrix = new DOMMatrix()
  for (let at: Element | null = element; at; at = at.parentElement) {
    const { rotate, transform } = getComputedStyle(at)
    let own = new DOMMatrix()
    if (rotate !== 'none') own = own.rotate(parseFloat(rotate))
    if (transform !== 'none') own = own.multiply(new DOMMatrix(transform))
    matrix = own.multiply(matrix)
  }
  const scale = Math.hypot(matrix.a, matrix.b)
  const { width, height } = getComputedStyle(element)
  return {
    turn: (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI,
    width: parseFloat(width) * scale,
    height: parseFloat(height) * scale,
  }
}

const inView = (box: DOMRect) =>
  box.width > 0 && box.bottom > 0 && box.right > 0 && box.top < window.innerHeight && box.left < window.innerWidth

/** From a point to the centre of a box. */
const from = ({ x, y }: { x: number; y: number }, box: DOMRect) => ({
  x: box.x + box.width / 2 - x,
  y: box.y + box.height / 2 - y,
})

function topOf(turn: number, height: number) {
  const angle = (turn * Math.PI) / 180
  const up = 0.47 * height
  return { x: up * Math.sin(angle), y: -up * Math.cos(angle) }
}

/** A picture of the bucket is the same one in every width (content/media-path.ts). */
const fileOf = (content: HTMLImageElement | HTMLVideoElement) =>
  (content.currentSrc || content.src).replace(/^.*?\/media\//, '')

function stackOf(element: Element | null): number {
  for (; element; element = element.parentElement) {
    const { zIndex } = getComputedStyle(element)
    if (zIndex !== 'auto') return Number(zIndex)
  }
  return 0
}
