// What a visitor's visit does to a Board: the drawing is BoardPiece's, and
// telling one press from another is usePresses'.
import { useMemo, useRef, useState, type RefObject } from 'react'
import type { ArrangementName, Board, Piece } from '../content/board.ts'
import type { BoardPieceProps } from './BoardPiece.tsx'
import { arrangementNow, boardSize, boardWidth, clampToBoard, fall, stackOrder, type Point } from './coordinates.ts'
import { pressedAt } from './pressed.ts'
import { usePresses } from './usePresses.ts'

/** How an Item differs from where Liz left it, in each Arrangement. */
type Change = {
  moved: Partial<Record<ArrangementName, Point>>
  stack: Partial<Record<ArrangementName, number>>
  held?: BoardPieceProps['held']
  /** Unpinned: it falls, and then it is gone. */
  falling?: BoardPieceProps['falling']
  gone?: boolean
}

/** How to draw each piece of a Board at this point of a visit to it. */
export function useVisit(board: Board, boardElement: RefObject<HTMLElement | null>) {
  const order = useMemo(
    () => ({ desktop: stackOrder(board.pieces, 'desktop'), phone: stackOrder(board.pieces, 'phone') }),
    [board],
  )
  const [changes, setChanges] = useState<ReadonlyMap<string, Change>>(new Map())
  /** How far above the Header the last Item pressed went. */
  const raised = useRef(0)

  function change(id: string, how: (now: Change) => Change) {
    setChanges((all) => new Map(all).set(id, how(all.get(id) ?? { moved: {}, stack: {} })))
  }

  const stackOf = (id: string) => {
    const mine = { desktop: order.desktop.get(id), phone: order.phone.get(id) }
    return { ...mine, ...changes.get(id)?.stack }
  }

  /** The pieces where they are now, without those that have fallen. */
  const standing = (arrangement: ArrangementName): Piece[] =>
    board.pieces
      .filter(({ id, spots }) => spots[arrangement] && !changes.get(id)?.falling)
      .map((piece) => {
        const spot = { ...piece.spots[arrangement]!, ...changes.get(piece.id)?.moved[arrangement] }
        return { ...piece, spots: { [arrangement]: { ...spot, stack: stackOf(piece.id)[arrangement]! } } }
      })

  const handlers = usePresses(boardElement, {
    at: (point, arrangement, room) => pressedAt(standing(arrangement), arrangement, point, room),
    take(id, arrangement, byFinger) {
      const piece = board.pieces.find((one) => one.id === id)!
      if (piece.kind !== 'item') return undefined
      raised.current += 1
      const stack = order[arrangement].size + 1 + raised.current
      change(id, (now) => ({
        ...now,
        stack: { ...now.stack, [arrangement]: stack },
        held: byFinger ? 'lifted' : undefined,
      }))
      return changes.get(id)?.moved[arrangement] ?? piece.spots[arrangement]!
    },
    move(id, arrangement, to) {
      // A finger may take it past the edge, to let go of it there.
      change(id, (now) => {
        const centre = now.held ? to : clampToBoard(to, boardSize(board, arrangement))
        return { ...now, moved: { ...now.moved, [arrangement]: centre } }
      })
    },
    letGo(id, arrangement) {
      change(id, (now) => {
        const at = now.moved[arrangement]
        if (!now.held || !at) return { ...now, held: undefined }
        const centre = clampToBoard(at, boardSize(board, arrangement))
        const isOff = centre.x !== at.x || centre.y !== at.y
        return { ...now, held: isOff ? 'sliding back' : undefined, moved: { ...now.moved, [arrangement]: centre } }
      })
    },
  })

  function unpin(piece: Piece, pin: HTMLElement) {
    const item = pin.closest('[data-piece]')!
    const top = Math.min(item.getBoundingClientRect().top, pin.getBoundingClientRect().top)
    const unit = boardElement.current!.getBoundingClientRect().width / boardWidth(arrangementNow())
    const falling = fall(top, window.innerHeight, unit)
    change(piece.id, (now) => ({ ...now, falling }))
  }

  return {
    /** For the element that holds the pieces. */
    handlers,
    /** Over every piece, as Liz left them. */
    headerStack: { desktop: order.desktop.size + 1, phone: order.phone.size + 1 },
    /** Nothing for a piece that has fallen away. */
    propsFor(piece: Piece): BoardPieceProps | undefined {
      const changed = changes.get(piece.id)
      if (changed?.gone) return undefined
      return {
        piece,
        stack: stackOf(piece.id),
        moved: changed?.moved,
        held: changed?.held,
        falling: changed?.falling,
        onFallen: () => change(piece.id, (now) => ({ ...now, gone: true })),
        onUnpin: (pin) => unpin(piece, pin),
      }
    },
  }
}
