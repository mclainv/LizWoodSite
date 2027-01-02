// What a press on a Board reaches. Pictures overlap and have see-through parts,
// and a browser only knows their boxes, so it is worked out here.
import type { ArrangementName, Picture, Piece } from '../content/board.ts'
import { pictureIn, type Point } from './coordinates.ts'
import { frameOf, onFrame, type Frame, type Part } from './frame.ts'

export type Pressed = { id: string; part: Part }

/** The room a finger needs to press something, each way, in screen px. */
export const FINGER = 44

/**
 * What is pressed at a point of the Board, or undefined on bare paper. A finger
 * needs `room`, `FINGER` in Board units, and a mouse none.
 *
 * With a finger the nearest Pin that has it in its room comes first, if the
 * middle of that Pin can be seen. Then it is whatever shows at the point, and on
 * bare paper a Label close by.
 */
export function pressedAt(pieces: Piece[], arrangement: ArrangementName, point: Point, room = 0): Pressed | undefined {
  const frontToBack = pieces
    .filter((piece) => piece.spots[arrangement] && (piece.kind === 'item' || piece.link))
    .sort((a, b) => b.spots[arrangement]!.stack - a.spots[arrangement]!.stack)
  if (room > 0) {
    const pin = pinNear(frontToBack, arrangement, point, room)
    if (pin) return { id: pin.id, part: 'pin' }
  }
  for (const piece of frontToBack) {
    if (piece.pin && isOn(frameOf(piece, arrangement, 'pin'), point)) return { id: piece.id, part: 'pin' }
    if (shows(piece, arrangement, point)) return { id: piece.id, part: 'piece' }
  }
  const labels = frontToBack.filter((piece) => piece.kind !== 'item')
  const label = nearest(labels, (piece) => withRoom(frameOf(piece, arrangement, 'piece'), room), point)
  return label && { id: label.id, part: 'piece' }
}

function pinNear(frontToBack: Piece[], arrangement: ArrangementName, point: Point, room: number): Piece | undefined {
  const items = frontToBack.filter((piece) => piece.kind === 'item')
  const inSight = items.filter((item, i) => {
    const middle = frameOf(item, arrangement, 'pin')
    return !items.slice(0, i).some((other) => shows(other, arrangement, middle))
  })
  return nearest(
    inSight,
    (item) => {
      // Some of the picture has to be left for opening it.
      const { width, height } = frameOf(item, arrangement, 'piece')
      return withRoom(frameOf(item, arrangement, 'pin'), Math.min(room, width / 2, height / 2))
    },
    point,
  )
}

/** Around the same middle, and at least `room` each way. */
const withRoom = (frame: Frame, room: number): Frame => ({
  ...frame,
  width: Math.max(frame.width, room),
  height: Math.max(frame.height, room),
})

/** The piece whose frame has the point in it, and its middle closest by. */
function nearest(pieces: Piece[], frame: (piece: Piece) => Frame, point: Point): Piece | undefined {
  const far = (piece: Piece) => Math.hypot(frame(piece).x - point.x, frame(piece).y - point.y)
  return pieces.filter((piece) => isOn(frame(piece), point)).sort((a, b) => far(a) - far(b))[0]
}

const isOn = (frame: Frame, point: Point) => {
  const { x, y } = onFrame(point, frame)
  return x >= 0 && x < 1 && y >= 0 && y < 1
}

/** Whether a piece shows at a point, if nothing covers it. A Label does between its letters too. */
function shows(piece: Piece, arrangement: ArrangementName, point: Point): boolean {
  const frame = frameOf(piece, arrangement, 'piece')
  return isOn(frame, point) && (piece.kind !== 'item' || isSeen(pictureIn(piece, arrangement), onFrame(point, frame)))
}

/** `at` is a share of the picture. */
function isSeen({ seen }: Picture, at: Point): boolean {
  if (!seen) return true
  const cell = Math.floor(at.y * seen.h) * seen.w + Math.floor(at.x * seen.w)
  return (atob(seen.cells).charCodeAt(cell >> 3) & (128 >> (cell & 7))) !== 0
}
