// Board units (docs/adr/0003) and how they meet the screen. Pages are drawn
// before anyone knows the screen, so the stylesheets do the scaling, from the
// sizes given here. A pointer is turned back into Board units here.
import type { ArrangementName, Board, Picture, Piece } from '../content/board.ts'

export type Point = { x: number; y: number }
export type Size = { width: number; height: number }

/** The screens that show the phone Arrangement. Stylesheets repeat this query. */
export const PHONE_SCREEN = '(orientation: portrait)'

export const DESKTOP_BOARD: Size = { width: 1500, height: 860 }
export const PHONE_WIDTH = 390
export const boardWidth = (arrangement: ArrangementName) => (arrangement === 'desktop' ? DESKTOP_BOARD.width : PHONE_WIDTH)
/** The Arrangement this screen shows. */
export const arrangementNow = (): ArrangementName => (window.matchMedia(PHONE_SCREEN).matches ? 'phone' : 'desktop')
/** How far a phone Board goes on below its lowest piece. */
const PHONE_FOOT = 104

/** The picture a piece shows in one Arrangement. */
export function pictureIn(piece: Piece, arrangement: ArrangementName): Picture {
  return piece.spots[arrangement]?.picture ?? piece.picture
}

export function phoneHeight(pieces: Piece[]): number {
  const bottoms = pieces.map((piece) => {
    const spot = piece.spots.phone
    if (!spot) return 0
    const picture = pictureIn(piece, 'phone')
    const height = (spot.width * picture.height) / picture.width
    const turn = (spot.rotation * Math.PI) / 180
    return spot.y + (spot.width * Math.abs(Math.sin(turn)) + height * Math.abs(Math.cos(turn))) / 2
  })
  return Math.max(0, ...bottoms) + PHONE_FOOT
}

/**
 * How wide something so many Board units across is drawn, as an image's `sizes`
 * says it: the sum board.module.css does for --u.
 */
export function drawnWidth({ desktop, phone }: Partial<Record<ArrangementName, number>>): string {
  const onDesktop = desktop && `calc(min(100vw / ${DESKTOP_BOARD.width}, 100vh / ${DESKTOP_BOARD.height}) * ${desktop})`
  const onPhone = phone && `calc(min(100vw, 600px) / ${PHONE_WIDTH} * ${phone})`
  return onDesktop && onPhone ? `${PHONE_SCREEN} ${onPhone}, ${onDesktop}` : onDesktop || onPhone || ''
}

export function boardSize(board: Board, arrangement: ArrangementName): Size {
  return arrangement === 'desktop' ? DESKTOP_BOARD : { width: PHONE_WIDTH, height: phoneHeight(board.pieces) }
}

/**
 * Each piece's place in one Arrangement's stack as a stylesheet can use it:
 * whole numbers from 1, where stored values may be fractions.
 */
export function stackOrder(pieces: Piece[], arrangement: ArrangementName): Map<string, number> {
  const inOrder = pieces
    .filter((piece) => piece.spots[arrangement])
    .sort((a, b) => a.spots[arrangement]!.stack - b.spots[arrangement]!.stack)
  return new Map(inOrder.map((piece, i) => [piece.id, i + 1]))
}

/**
 * Where a point of the window is on a Board, given where and how wide the Board
 * is drawn in that window.
 */
export function toBoard(point: Point, drawn: { left: number; top: number; width: number }, boardWidth: number): Point {
  const unit = drawn.width / boardWidth
  return { x: (point.x - drawn.left) / unit, y: (point.y - drawn.top) / unit }
}

export function clampToBoard({ x, y }: Point, { width, height }: Size): Point {
  return { x: Math.min(Math.max(x, 0), width), y: Math.min(Math.max(y, 0), height) }
}

// One speed on every Board: 620 units in 1.5 s, the pause before it included.
export const FALL_PAUSE = 0.1
const FALL_ACCELERATION = (2 * 620) / (1.5 - FALL_PAUSE) ** 2

/**
 * The fall that takes something whose top is at `top` out of the window: how far
 * in Board units, and for how many seconds after the pause. `top` and
 * `windowHeight` are screen px, `unit` the size of a Board unit in them.
 */
export function fall(top: number, windowHeight: number, unit: number): { distance: number; seconds: number } {
  const distance = Math.max(0, windowHeight - top) / unit
  return { distance, seconds: Math.sqrt((2 * distance) / FALL_ACCELERATION) }
}
