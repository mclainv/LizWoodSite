import { clampToBoard, DESKTOP_BOARD, PHONE_WIDTH, type Point } from '../board/coordinates.ts'
import type { ArrangementName, Piece } from '../content/board.ts'
import type { ReadyFile } from '../server/editor-data.ts'
import { piecesOn, type DeskPiece } from './desk.ts'
import type { Edits } from './edits.ts'
import type { Rows } from './rows.ts'
import { waitingSpot } from './waiting.ts'
import type { Draft } from './what-changed.ts'

type File = Draft['media'][number]

/** The width of a star or an arrow that isn't on any Board yet. */
const STAR = { desktop: 36, phone: 29 }
const PIN = 40
const NO_PIN = { pin_media_id: null, pin_x: null, pin_y: null, pin_width: null, pin_rotation: null }

/**
 * The rows of a new piece. It is placed in the view Liz is working in, at `at`
 * if that is given, and waits in the other. A star or an arrow is in one only.
 */
export function newPiece(
  draft: Draft, ready: ReadyFile[],
  { board, kind, file, view, at, alt = '', project = null }: {
    board: string
    kind: Piece['kind']
    file: File
    view: ArrangementName
    at?: Point
    alt?: string
    /** The Project it opens. */
    project?: string | null
  },
): Required<Pick<Rows, 'media' | 'piece' | 'placement'>> {
  const id = crypto.randomUUID()
  const pieces = piecesOn(draft, ready, board)
  const its = { kind, picture: file, opens: { project, board: null, url: null } }

  const place = (arrangement: ArrangementName) => {
    const free = waitingSpot(pieces, arrangement, its, isArrow(ready))
    const size = arrangement === 'desktop' ? DESKTOP_BOARD : { width: PHONE_WIDTH, height: Infinity }
    const width = kind === 'decoration' ? usualWidth(draft, file.id, arrangement) : free.width
    const where = arrangement === view && at ? clampToBoard(at, size) : free
    return {
      piece_id: id, arrangement, x: where.x, y: where.y, width, rotation: free.rotation, stack: free.stack,
      waiting: arrangement === view ? (0 as const) : (1 as const), media_id: null,
    }
  }
  const views: ArrangementName[] = kind === 'decoration' ? [view] : ['desktop', 'phone']
  return {
    media: [file],
    piece: [{
      id, board, kind, media_id: file.id, alt, link_project_id: project, link_board: null, link_url: null,
      ...(kind === 'item' ? pinFor(draft, ready, board) : NO_PIN),
    }],
    placement: views.map(place),
  }
}

/**
 * Has a piece open something else. Where it is still Waiting, it goes to wait
 * beside what opens the same.
 */
export function openInstead(piece: DeskPiece, opens: DeskPiece['opens'], pieces: DeskPiece[], ready: ReadyFile[]): Edits {
  const others = pieces.filter(({ id }) => id !== piece.id)
  const placement = piece.waiting.map((arrangement) => {
    const { x, y, width, rotation } = waitingSpot(others, arrangement, { ...piece, opens }, isArrow(ready))
    return { piece_id: piece.id, arrangement, x, y, width, rotation }
  })
  const change = { id: piece.id, link_project_id: opens.project, link_board: opens.board, link_url: opens.url }
  return { change: { piece: [change], ...(placement.length > 0 && { placement }) } }
}

/** Arrows point at things, so nothing is to cover them. */
function isArrow(ready: ReadyFile[]) {
  const files = new Set(ready.filter((one) => one.ready === 'arrow').map((one) => one.file))
  return ({ picture }: DeskPiece) => files.has(picture.file)
}

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]

function usualWidth(draft: Draft, file: string, arrangement: ArrangementName): number {
  const same = new Set(draft.piece.filter((piece) => piece.media_id === file).map(({ id }) => id))
  const widths = draft.placement.filter((p) => p.arrangement === arrangement && same.has(p.piece_id)).map((p) => p.width)
  return median(widths) ?? STAR[arrangement]
}

/** The Pin this Board has fewest of, as large as it usually is, at the top of the picture. */
function pinFor(draft: Draft, ready: ReadyFile[], board: string) {
  const uses = (pin: ReadyFile) => draft.piece.filter((piece) => piece.board === board && piece.pin_media_id === pin.id).length
  const [pin] = ready.filter((one) => one.ready === 'pin').sort((a, b) => uses(a) - uses(b))
  if (!pin) throw new Error('There is no Pin to put it up with.')
  const widths = draft.piece.filter((piece) => piece.pin_media_id === pin.id).map((piece) => piece.pin_width!)
  return { pin_media_id: pin.id, pin_x: 0.5, pin_y: 0.05, pin_width: median(widths) ?? PIN, pin_rotation: 0 }
}
