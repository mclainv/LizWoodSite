import type { Point } from '../board/coordinates.ts'
import type { Pin } from '../content/board.ts'

// How a picture or a Pin lies on a Board, in Board units, and what the handles
// and fingers do to it. Each gesture is worked out from where things were when
// it started, so rounding never adds up.

/** Its centre, size and turn in degrees. */
export type Frame = { x: number; y: number; width: number; height: number; rotation: number }
/** Which corner: left or right, top or bottom. */
export type Corner = readonly [-1 | 1, -1 | 1]
export type Box = { left: number; top: number; right: number; bottom: number }

/** Turning snaps upright this close to it. */
const UPRIGHT = 2
/** With Shift. */
const STEP = 10

const limit = (value: number, least: number, most: number) => Math.min(Math.max(value, least), most)

function turned({ x, y }: Point, degrees: number): Point {
  const angle = (degrees * Math.PI) / 180
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

/** The same turn, from -180 up to 180 degrees. */
const shortest = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180

export function moveFrame(frame: Frame, from: Point, to: Point): Frame {
  return { ...frame, x: frame.x + to.x - from.x, y: frame.y + to.y - from.y }
}

const scaled = (frame: Frame, by: number) => ({ width: frame.width * by, height: frame.height * by })

/** The picture keeps its proportions, and the corner opposite `corner` its place. */
export function resizeFrame(frame: Frame, corner: Corner, from: Point, to: Point, least: number): Frame {
  // The diagonal, from the corner that stays to the one that is pulled.
  const half = turned({ x: (corner[0] * frame.width) / 2, y: (corner[1] * frame.height) / 2 }, frame.rotation)
  const length = Math.hypot(half.x, half.y)
  const along = { x: half.x / length, y: half.y / length }
  // Only what the pointer moves along the diagonal counts.
  const pulled = (to.x - from.x) * along.x + (to.y - from.y) * along.y
  const by = Math.max(least / frame.width, 1 + pulled / (2 * length))
  return { ...frame, ...scaled(frame, by), x: frame.x + half.x * (by - 1), y: frame.y + half.y * (by - 1) }
}

const angleFrom = (centre: Point, point: Point) => (Math.atan2(point.y - centre.y, point.x - centre.x) * 180) / Math.PI

export function turnFrame(frame: Frame, from: Point, to: Point, inSteps: boolean): Frame {
  const rotation = shortest(frame.rotation + angleFrom(frame, to) - angleFrom(frame, from))
  // Adding 0 makes a zero of -0.
  if (inSteps) return { ...frame, rotation: Math.round(rotation / STEP) * STEP + 0 }
  return { ...frame, rotation: Math.abs(rotation) < UPRIGHT ? 0 : rotation }
}

type Fingers = readonly [Point, Point]

export function pinchFrame(frame: Frame, from: Fingers, to: Fingers, least: number): Frame {
  const middle = ([a, b]: Fingers) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  const apart = ([a, b]: Fingers) => Math.hypot(b.x - a.x, b.y - a.y)
  const by = Math.max(least / frame.width, apart(to) / apart(from))
  const rotation = shortest(frame.rotation + angleFrom(to[0], to[1]) - angleFrom(from[0], from[1]))
  return { ...moveFrame(frame, middle(from), middle(to)), ...scaled(frame, by), rotation }
}

/** A point of the Board as a share of the picture: 0 to 1 is on it. */
export function onFrame(point: Point, frame: Frame): Point {
  const { x, y } = turned({ x: point.x - frame.x, y: point.y - frame.y }, -frame.rotation)
  return { x: x / frame.width + 0.5, y: y / frame.height + 0.5 }
}

type PinSpot = Omit<Pin, 'picture'>

/** Where a Pin is on the Board. `proportion` is its picture's width by its height. */
export function pinFrame(picture: Frame, pin: PinSpot, proportion: number): Frame {
  const from = turned({ x: (pin.x - 0.5) * picture.width, y: (pin.y - 0.5) * picture.height }, picture.rotation)
  return {
    x: picture.x + from.x,
    y: picture.y + from.y,
    width: pin.width,
    height: pin.width / proportion,
    rotation: shortest(picture.rotation + pin.rotation),
  }
}

/** The Pin to store for one that is put at `pin` on the Board. Its centre stays on the picture, or close by. */
export function pinFrom(picture: Frame, pin: Frame): PinSpot {
  const { x, y } = onFrame(pin, picture)
  return {
    x: limit(x, -0.1, 1.1),
    y: limit(y, -0.1, 1.1),
    width: pin.width,
    rotation: shortest(pin.rotation - picture.rotation),
  }
}

/** The upright box round something turned. */
export function boxOf({ x, y, width, height, rotation }: Frame): Box {
  const angle = (rotation * Math.PI) / 180
  const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))]
  const [across, down] = [(width * cos + height * sin) / 2, (width * sin + height * cos) / 2]
  return { left: x - across, top: y - down, right: x + across, bottom: y + down }
}

export function framesTouch(one: Frame, other: Frame): boolean {
  const [a, b] = [boxOf(one), boxOf(other)]
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
}
