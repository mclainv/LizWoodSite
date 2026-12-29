// A likeness of a picture of the page being left, which React takes away before
// it can fall. It is made of new, bare elements, not of the page's own: nothing
// in it has an id, a name or a role, can be focused or pressed, or plays.
// (`appendChild`, since the Worker's types give `append` another meaning.)
import { drawn, type Picture } from './pictures.ts'

export type Copy = {
  element: HTMLElement
  pin?: HTMLElement
  /** The turn of the Pin against its Item. */
  pinTurn: number
}

/** Where the picture was in the window. Nothing for one that had not arrived: nothing was seen. */
export function copyOf(picture: Picture): Copy | undefined {
  const { content, x, y, width, height, turn, stack } = picture
  const element = document.createElement('div')
  place(element, { x, y, width, height }, turn)
  element.style.zIndex = String(stack)

  const likeness = content instanceof HTMLVideoElement ? frameOf(content, width, height) : imageOf(content)
  if (!likeness) return undefined
  element.appendChild(likeness)
  // What lies over a video until it is pressed, drawn by its class.
  if (content instanceof HTMLVideoElement) {
    for (const over of content.parentElement!.children) {
      if (over !== content) element.appendChild(document.createElement('div')).className = over.className
    }
  }

  const pinImage = picture.pin?.querySelector('img')
  const pin = pinImage && imageOf(pinImage)
  if (!picture.pin || !pin) return { element, pinTurn: 0 }
  const box = picture.pin.getBoundingClientRect()
  // Where the Pin is on the Item, before the Item is turned.
  const angle = (-turn * Math.PI) / 180
  const across = box.x + box.width / 2 - x
  const down = box.y + box.height / 2 - y
  const size = drawn(picture.pin.querySelector('img')!)
  const pinTurn = size.turn - turn
  place(
    pin,
    {
      x: width / 2 + across * Math.cos(angle) - down * Math.sin(angle),
      y: height / 2 + across * Math.sin(angle) + down * Math.cos(angle),
      width: size.width,
      height: size.height,
    },
    pinTurn,
  )
  element.appendChild(pin)
  return { element, pin, pinTurn }
}

function place(element: HTMLElement, at: { x: number; y: number; width: number; height: number }, turn: number) {
  Object.assign(element.style, {
    position: 'absolute',
    left: `${at.x - at.width / 2}px`,
    top: `${at.y - at.height / 2}px`,
    width: `${at.width}px`,
    height: `${at.height}px`,
    transform: `rotate(${turn}deg)`,
  })
}

function imageOf(image: HTMLImageElement) {
  if (!image.complete || !image.naturalWidth) return undefined
  const copy = new Image()
  copy.alt = ''
  copy.draggable = false
  // The very address it was drawn from, so that nothing is fetched again.
  copy.src = image.currentSrc || image.src
  Object.assign(copy.style, {
    display: 'block',
    width: '100%',
    height: '100%',
    objectFit: getComputedStyle(image).objectFit,
  })
  return copy
}

/** The frame a video stood at, or black where it has none to give. */
function frameOf(video: HTMLVideoElement, width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', background: '#000' })
  canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
  return canvas
}
