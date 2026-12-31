import { clampToBoard, DESKTOP_BOARD, PHONE_WIDTH, pictureIn, type Point } from '../board/coordinates.ts'
import type { ArrangementName, Picture, Piece, Pin, Spot } from '../content/board.ts'
import type { Edits } from './edits.ts'
import { framesTouch, onFrame, pinFrame, pinFrom, type Frame } from './geometry.ts'
import type { Draft } from './what-changed.ts'

// The pieces of a Board as the Editor handles them: read from the Draft, found
// under a pointer, moved and restacked. Whatever changes something answers with
// the `Edits` to save.

/** `link` is always null: in the Editor a press picks a piece and opens nothing. */
export type DeskPiece = Piece & {
  /** Where it is Waiting to be placed. */
  waiting: ArrangementName[]
  /** What visitors open with it. */
  opens: { project: string | null; board: string | null; url: string | null }
}

/** A piece is worked as a whole, or by its Pin alone. */
export type Part = 'piece' | 'pin'

type File = Draft['media'][number]

/** Every piece of a Board, those that open an Unfinished Project too. `ready` are the files on offer. */
export function piecesOn(draft: Draft, ready: File[], board: string): DeskPiece[] {
  const files = new Map([...ready, ...draft.media].map((file) => [file.id, file]))
  const picture = (id: string): Picture => {
    const { file, width, height } = files.get(id) ?? { file: '', width: 1, height: 1 }
    return { file, width, height }
  }
  const places = new Map<string, Draft['placement']>()
  for (const place of draft.placement) places.set(place.piece_id, [...(places.get(place.piece_id) ?? []), place])

  return draft.piece
    .filter((row) => row.board === board)
    .map((row): DeskPiece => {
      const its = places.get(row.id) ?? []
      const spot = ({ x, y, width, rotation, stack, media_id }: Draft['placement'][number]): Spot => ({
        x, y, width, rotation, stack, ...(media_id !== null && { picture: picture(media_id) }),
      })
      const piece = {
        id: row.id,
        picture: picture(row.media_id),
        alt: row.alt,
        link: null,
        spots: Object.fromEntries(its.map((place) => [place.arrangement, spot(place)])),
        waiting: its.filter((place) => place.waiting === 1).map((place) => place.arrangement),
        opens: { project: row.link_project_id, board: row.link_board, url: row.link_url },
      }
      if (row.kind !== 'item') return { ...piece, kind: row.kind, pin: null }
      const pin = { picture: picture(row.pin_media_id!), x: row.pin_x!, y: row.pin_y!, width: row.pin_width!, rotation: row.pin_rotation! }
      return { ...piece, kind: 'item', pin }
    })
}

/** What Liz knows each kind of piece as. */
export const KINDS: Record<Piece['kind'], string> = { item: 'Picture', label: 'Label', plain: 'Fixed picture', decoration: 'Star or arrow' }

/** What to call a piece when speaking to Liz. */
export function nameOf({ kind, alt }: Pick<Piece, 'kind' | 'alt'>): string {
  if (kind === 'decoration') return KINDS.decoration
  return alt.trim() || `${KINDS[kind]} without a description`
}

/**
 * The piece as `BoardPiece` should draw it to show one Arrangement in any
 * window: the stylesheet picks the numbers by the window's shape, so both sets
 * are the same. Undefined if it is not in that Arrangement.
 */
export function shownAt(piece: DeskPiece, arrangement: ArrangementName): Piece | undefined {
  const spot = piece.spots[arrangement]
  return spot && { ...piece, picture: pictureIn(piece, arrangement), spots: { desktop: spot, phone: spot } }
}

/** Where a piece that is in this Arrangement lies, or its Pin. */
export function frameOf(piece: DeskPiece, arrangement: ArrangementName, part: Part): Frame {
  const { x, y, width, rotation } = piece.spots[arrangement]!
  const picture = pictureIn(piece, arrangement)
  const frame = { x, y, width, height: (width * picture.height) / picture.width, rotation }
  if (part === 'piece' || !piece.pin) return frame
  return pinFrame(frame, piece.pin, piece.pin.picture.width / piece.pin.picture.height)
}

export type Move = { id: string; spots?: Partial<Record<ArrangementName, Partial<Spot>>>; pin?: Partial<Pin>; edits: Edits }

const round = (value: number, digits: number) => Number(value.toFixed(digits)) + 0

/** Puts a piece, or its Pin, where `to` says. */
export function moveTo(piece: DeskPiece, arrangement: ArrangementName, part: Part, to: Frame): Move {
  const { id } = piece
  if (part === 'pin') {
    const at = pinFrom(frameOf(piece, arrangement, 'piece'), to)
    const pin = { x: round(at.x, 4), y: round(at.y, 4), width: round(at.width, 2), rotation: round(at.rotation, 2) }
    const change = { id, pin_x: pin.x, pin_y: pin.y, pin_width: pin.width, pin_rotation: pin.rotation }
    return { id, pin, edits: { change: { piece: [change] } } }
  }
  const from = frameOf(piece, arrangement, 'piece')
  // A phone Board follows its lowest piece down.
  const board = arrangement === 'desktop' ? DESKTOP_BOARD : { width: PHONE_WIDTH, height: Infinity }
  const centre = clampToBoard(to, board)
  // Only what changes, so that someone else can be changing the rest.
  const spot = {
    ...((to.x !== from.x || to.y !== from.y) && { x: round(centre.x, 2), y: round(centre.y, 2) }),
    ...(to.width !== from.width && { width: round(to.width, 2) }),
    ...(to.rotation !== from.rotation && { rotation: round(to.rotation, 2) }),
  }
  return {
    id,
    spots: { [arrangement]: spot },
    edits: { change: { placement: [{ piece_id: id, arrangement, ...spot, waiting: 0 }] } },
  }
}

/** The piece with a move that is not in the Draft yet. */
export function withMove(piece: DeskPiece, { spots = {}, pin }: Move): DeskPiece {
  const moved = Object.fromEntries(
    Object.entries(piece.spots).map(([arrangement, spot]) => {
      const change = spots[arrangement as ArrangementName]
      return [arrangement, change ? { ...spot, ...change } : spot]
    }),
  )
  const after = { ...piece, spots: moved, waiting: piece.waiting.filter((arrangement) => !spots[arrangement]) }
  return (pin && after.pin ? { ...after, pin: { ...after.pin, ...pin } } : after) as DeskPiece
}

const backToFront = (pieces: DeskPiece[], arrangement: ArrangementName) =>
  pieces
    .filter((piece) => piece.spots[arrangement])
    .sort((a, b) => a.spots[arrangement]!.stack - b.spots[arrangement]!.stack)

/** Whether a picture can be seen at a point, or within `slop` of it. Both are shares of the picture. */
export type Seen = (id: string, at: Point, slop: Point) => boolean

/**
 * The pieces at a point of the Board, front to back, but stars and arrows
 * last: they are small, many, and rarely what is meant. A miss by up to `slop`
 * Board units counts.
 */
export function under(
  pieces: DeskPiece[], arrangement: ArrangementName, point: Point, slop: number, seen: Seen = () => true,
): string[] {
  const found = backToFront(pieces, arrangement).filter((piece) => {
    const frame = frameOf(piece, arrangement, 'piece')
    const at = onFrame(point, frame)
    const near = { x: slop / frame.width, y: slop / frame.height }
    const inside = at.x >= -near.x && at.x <= 1 + near.x && at.y >= -near.y && at.y <= 1 + near.y
    return inside && seen(piece.id, at, near)
  })
  const isStar = (piece: DeskPiece) => piece.kind === 'decoration'
  return [...found.filter((p) => !isStar(p)).reverse(), ...found.filter(isStar).reverse()].map((piece) => piece.id)
}

export type Restack = 'forward' | 'backward' | 'front' | 'back'

/** Less room than this between two stack values, and the whole Arrangement is numbered afresh. */
const ROOM = 1e-6

/**
 * Forward and backward go past the next piece that this one touches. Answers
 * with undefined if it is already as far as it can go.
 */
export function restack(pieces: DeskPiece[], arrangement: ArrangementName, id: string, how: Restack): Edits | undefined {
  const all = backToFront(pieces, arrangement)
  const now = all.findIndex((piece) => piece.id === id)
  const frame = frameOf(all[now]!, arrangement, 'piece')
  const touches = (other: DeskPiece) => framesTouch(frame, frameOf(other, arrangement, 'piece'))
  const others = all.toSpliced(now, 1)
  // Its place among the others: before `others[place]`.
  const place = {
    front: () => others.length,
    back: () => 0,
    forward: () => others.findIndex((other, i) => i >= now && touches(other)) + 1 || now,
    backward: () => {
      const next = others.findLastIndex((other, i) => i < now && touches(other))
      return next === -1 ? now : next
    },
  }[how]()
  if (place === now) return undefined

  const stackOf = (piece?: DeskPiece) => piece?.spots[arrangement]!.stack
  const [below, above] = [stackOf(others[place - 1]), stackOf(others[place])]
  if (below !== undefined && above !== undefined && above - below < ROOM) {
    const inOrder = others.toSpliced(place, 0, all[now]!)
    return { change: { placement: inOrder.map((piece, i) => ({ piece_id: piece.id, arrangement, stack: i + 1 })) } }
  }
  const stack = below === undefined ? above! - 1 : above === undefined ? below + 1 : (below + above) / 2
  return { change: { placement: [{ piece_id: id, arrangement, stack }] } }
}
