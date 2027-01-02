// How a picture or its Pin lies on a Board.
import type { ArrangementName, Piece, Pin } from '../content/board.ts'
import { pictureIn, type Point } from './coordinates.ts'

/** Its centre and size in Board units, and its turn in degrees. */
export type Frame = { x: number; y: number; width: number; height: number; rotation: number }

/** A piece is worked as a whole, or by its Pin alone. */
export type Part = 'piece' | 'pin'

/** Where a piece that is in this Arrangement lies, or its Pin. */
export function frameOf(piece: Piece, arrangement: ArrangementName, part: Part): Frame {
  const { x, y, width, rotation } = piece.spots[arrangement]!
  const picture = pictureIn(piece, arrangement)
  const frame = { x, y, width, height: (width * picture.height) / picture.width, rotation }
  if (part === 'piece' || !piece.pin) return frame
  return pinFrame(frame, piece.pin, piece.pin.picture.width / piece.pin.picture.height)
}

/** Where a Pin is on the Board. `proportion` is its picture's width by its height. */
export function pinFrame(picture: Frame, pin: Omit<Pin, 'picture'>, proportion: number): Frame {
  const from = turned({ x: (pin.x - 0.5) * picture.width, y: (pin.y - 0.5) * picture.height }, picture.rotation)
  return {
    x: picture.x + from.x,
    y: picture.y + from.y,
    width: pin.width,
    height: pin.width / proportion,
    rotation: shortest(picture.rotation + pin.rotation),
  }
}

/** A point of the Board as a share of the picture: 0 to 1 is on it. */
export function onFrame(point: Point, frame: Frame): Point {
  const { x, y } = turned({ x: point.x - frame.x, y: point.y - frame.y }, -frame.rotation)
  return { x: x / frame.width + 0.5, y: y / frame.height + 0.5 }
}

export function turned({ x, y }: Point, degrees: number): Point {
  const angle = (degrees * Math.PI) / 180
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

/** The same turn, from -180 up to 180 degrees. */
export const shortest = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180
