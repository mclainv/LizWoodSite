import { DESKTOP_BOARD, phoneHeight, PHONE_WIDTH, type Point } from '../board/coordinates.ts'
import type { ArrangementName, Spot } from '../content/board.ts'
import { frameOf, type DeskPiece, type Seen } from './desk.ts'
import { boxOf, type Box, type Frame } from './geometry.ts'

// Where a new piece waits until Liz places it. Worked out once, when it is
// added, and stored, so that it doesn't wander while other pieces move.

/** The Board is looked at in squares of this many units. */
const CELL = 5
/** Room kept round Labels and other things that are not to be covered. */
const MARGIN = 6
/** The most of any Item's visible part that may be hidden. */
const MOST_HIDDEN = 0.2
/** Smaller and smaller, beside another Item and then on free paper. */
const BESIDE = [1, 0.9, 0.8, 0.7, 0.6]
const ON_PAPER = Array.from({ length: 15 }, (_, i) => 1 - i * 0.05)
/** How close to the other Item: 1 is edge to edge. */
const CLOSE = [0.95, 0.85, 0.75]
/** The area of a piece on a Board without Items. */
const USUAL = { desktop: 200 * 200, phone: 150 * 150 }

type New = Pick<DeskPiece, 'kind' | 'picture' | 'opens'>

/**
 * Beside an Item that opens the same thing, overlapping it a little; if there is
 * none or no room, on the largest free patch, or at the foot of a phone Board.
 * `isKept` says which stars and arrows are not to be covered either.
 */
export function waitingSpot(
  pieces: DeskPiece[], arrangement: ArrangementName, { kind, picture, opens }: New,
  { seen = () => true, isKept = () => false }: { seen?: Seen; isKept?: (piece: DeskPiece) => boolean } = {},
): Spot {
  const here = pieces.filter((piece) => piece.spots[arrangement])
  const items = here
    .filter((piece) => piece.kind === 'item')
    .sort((a, b) => a.spots[arrangement]!.stack - b.spots[arrangement]!.stack)
    .map((piece) => ({ piece, frame: frameOf(piece, arrangement, 'piece') }))
  const beside = items.filter(({ piece }) => opensSame(piece.opens, opens))

  const foot = phoneHeight(here) - phoneHeight([])
  const room: Box = arrangement === 'desktop'
    ? { left: 4, top: 150, right: DESKTOP_BOARD.width - 4, bottom: 806 } // between the Header and the Credit
    : { left: 4, top: 110, right: PHONE_WIDTH - 4, bottom: foot + 20 }
  const grid = gridFor(room)

  // What each square shows: 0 is paper, and otherwise the topmost Item, from 1.
  const top = new Int16Array(grid.size)
  items.forEach(({ piece, frame }, i) => {
    const near = { x: 0, y: 0 }
    grid.each(frame, (cell, at) => {
      if (seen(piece.id, at, near)) top[cell] = i + 1
    })
  })
  const visible = new Uint32Array(items.length + 1)
  for (const item of top) visible[item]!++
  const kept = new Uint8Array(grid.size)
  for (const piece of here.filter((one) => one.kind === 'label' || one.kind === 'plain' || isKept(one))) {
    const { width, height, ...rest } = frameOf(piece, arrangement, 'piece')
    grid.each({ ...rest, width: width + 2 * MARGIN, height: height + 2 * MARGIN }, (cell) => {
      kept[cell] = 1
    })
  }

  const like = beside.length > 0 ? beside : items
  const area = median(like.map(({ frame }) => frame.width * frame.height)) ?? USUAL[arrangement]
  const proportion = picture.width / picture.height
  // Never wider than there is room for, whatever its shape.
  const widest = Math.min(Math.sqrt(area * proportion), (room.right - room.left) * 0.9)
  const tilt = kind !== 'item' || !beside[0] ? 0 : beside[0].frame.rotation > 0 ? -5 : 5
  const stack = Math.max(0, ...here.map((piece) => piece.spots[arrangement]!.stack)) + 1
  const frameAt = ({ x, y }: Point, by: number, rotation: number): Frame =>
    ({ x, y, width: widest * by, height: (widest * by) / proportion, rotation })
  const spotOf = ({ x, y, width, rotation }: Frame): Spot => ({ x: round(x), y: round(y), width: round(width), rotation, stack })
  const fits = (frame: Frame) => {
    const { left, top: above, right, bottom } = boxOf(frame)
    return left >= room.left && right <= room.right && above >= room.top && bottom <= room.bottom
  }

  /** How much of the Items it would hide, or undefined if it can't be there. */
  function hides(frame: Frame): number | undefined {
    const hidden = new Map<number, number>()
    const free = grid.each(frame, (cell) => {
      if (kept[cell]) return false
      const item = top[cell]!
      if (item > 0) hidden.set(item, (hidden.get(item) ?? 0) + 1)
      return true
    })
    const most = kind === 'item' ? MOST_HIDDEN : 0
    if (!free || [...hidden].some(([item, cells]) => cells / visible[item]! > most)) return undefined
    return [...hidden.values()].reduce((sum, cells) => sum + cells, 0)
  }

  for (const by of BESIDE) {
    let best: { frame: Frame; hidden: number } | undefined
    for (const { frame: other } of beside) {
      for (const at of around(other, frameAt(other, by, tilt))) {
        const frame = frameAt(at, by, tilt)
        const hidden = fits(frame) ? hides(frame) : undefined
        if (hidden !== undefined && (!best || hidden < best.hidden)) best = { frame, hidden }
      }
    }
    if (best) return spotOf(best.frame)
  }

  if (arrangement === 'phone') {
    const { height } = frameAt({ x: 0, y: 0 }, 1, 0)
    return spotOf(frameAt({ x: PHONE_WIDTH / 2, y: Math.max(room.bottom, room.top) + height / 2 }, 1, 0))
  }
  for (const by of ON_PAPER) {
    for (let y = room.top; y < room.bottom; y += 3 * CELL) {
      for (let x = room.left; x < room.right; x += 3 * CELL) {
        const frame = frameAt({ x, y }, by, 0)
        if (fits(frame) && grid.each(frame, (cell) => !kept[cell] && top[cell] === 0)) return spotOf(frame)
      }
    }
  }
  return spotOf(frameAt({ x: DESKTOP_BOARD.width / 2, y: DESKTOP_BOARD.height / 2 }, 0.6, 0))
}

const round = (value: number) => Number(value.toFixed(2))
const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]

function opensSame(one: DeskPiece['opens'], other: DeskPiece['opens']): boolean {
  if (!other.project && !other.board && !other.url) return false
  return one.project === other.project && one.board === other.board && one.url === other.url
}

/** Centres that bring `frame` up to `other` from every side. */
function* around(other: Frame, frame: Frame): Generator<Point> {
  const [a, b] = [boxOf(other), boxOf(frame)]
  const across = (a.right - a.left + b.right - b.left) / 2
  const down = (a.bottom - a.top + b.bottom - b.top) / 2
  for (let degrees = 0; degrees < 360; degrees += 10) {
    const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
    const touching = Math.min(across / Math.abs(cos), down / Math.abs(sin))
    for (const close of CLOSE) yield { x: other.x + cos * touching * close, y: other.y + sin * touching * close }
  }
}

/** The squares of the part of a Board where something may wait. */
function gridFor(room: Box) {
  const columns = Math.ceil(room.right / CELL)
  const rows = Math.max(0, Math.ceil(room.bottom / CELL))
  return {
    size: columns * rows,
    /** Every square whose middle is on `frame`, until `visit` answers false. Answers whether none did. */
    each(frame: Frame, visit: (cell: number, at: Point) => boolean | void): boolean {
      const { left, top, right, bottom } = boxOf(frame)
      const angle = (frame.rotation * Math.PI) / 180
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
      for (let row = Math.max(0, Math.floor(top / CELL)); row < rows && row * CELL < bottom; row++) {
        for (let column = Math.max(0, Math.floor(left / CELL)); column < columns && column * CELL < right; column++) {
          const [dx, dy] = [(column + 0.5) * CELL - frame.x, (row + 0.5) * CELL - frame.y]
          const at = { x: (dx * cos + dy * sin) / frame.width + 0.5, y: (dy * cos - dx * sin) / frame.height + 0.5 }
          if (at.x < 0 || at.x > 1 || at.y < 0 || at.y > 1) continue
          if (visit(row * columns + column, at) === false) return false
        }
      }
      return true
    },
  }
}
