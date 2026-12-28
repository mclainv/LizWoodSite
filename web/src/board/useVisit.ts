// What a visitor's visit does to a Board: the drawing is BoardPiece's.
import { useMemo, useRef, useState, type MouseEvent, type PointerEvent, type RefObject } from 'react'
import type { ArrangementName, Board, Piece } from '../content/board.ts'
import type { BoardPieceProps } from './BoardPiece.tsx'
import { PHONE_SCREEN, boardSize, clampToBoard, fall, stackOrder, toBoard, type Point } from './coordinates.ts'

/** How an Item differs from where Liz left it, in each Arrangement. */
type Change = {
  moved: Partial<Record<ArrangementName, Point>>
  stack: Partial<Record<ArrangementName, number>>
  /** Unpinned: it falls, and then it is gone. */
  falling?: BoardPieceProps['falling']
  gone?: boolean
}

/** A press on an Item, which more than `DRAG_AFTER` screen px of movement makes a drag. */
type Press = {
  id: string
  pointerId: number
  arrangement: ArrangementName
  start: Point
  /** From the Item's centre to the point pressed, in Board units. */
  grab: Point
  dragging: boolean
}

const DRAG_AFTER = 5

const arrangementNow = (): ArrangementName => (window.matchMedia(PHONE_SCREEN).matches ? 'phone' : 'desktop')

/** How to draw each piece of a Board at this point of a visit to it. */
export function useVisit(board: Board, boardElement: RefObject<HTMLElement | null>) {
  const order = useMemo(
    () => ({ desktop: stackOrder(board.pieces, 'desktop'), phone: stackOrder(board.pieces, 'phone') }),
    [board],
  )
  const [changes, setChanges] = useState<ReadonlyMap<string, Change>>(new Map())
  /** How far above the Header the last Item pressed went. */
  const raised = useRef(0)
  const press = useRef<Press>(null)
  const dragged = useRef(false)

  function change(id: string, how: (now: Change) => Change) {
    setChanges((all) => new Map(all).set(id, how(all.get(id) ?? { moved: {}, stack: {} })))
  }

  /** A point of the window on the Board as it is drawn now. */
  function onBoard({ clientX, clientY }: PointerEvent, arrangement: ArrangementName): Point {
    const drawn = boardElement.current!.getBoundingClientRect()
    return toBoard({ x: clientX, y: clientY }, drawn, boardSize(board, arrangement).width)
  }

  function down(piece: Piece, event: PointerEvent) {
    dragged.current = false
    // A finger scrolls: its gestures are another ticket (issue #11).
    if (event.button !== 0 || event.pointerType === 'touch') return
    const target = event.target as Element
    if (target.closest('button')) return // the Pin

    const arrangement = arrangementNow()
    const centre = changes.get(piece.id)?.moved[arrangement] ?? piece.spots[arrangement]!
    const point = onBoard(event, arrangement)
    press.current = {
      id: piece.id,
      pointerId: event.pointerId,
      arrangement,
      start: { x: event.clientX, y: event.clientY },
      grab: { x: point.x - centre.x, y: point.y - centre.y },
      dragging: false,
    }
    // Captured by what was pressed, not the box around it, so a click still reaches the link.
    target.setPointerCapture(event.pointerId)

    raised.current += 1
    const stack = order[arrangement].size + 1 + raised.current
    change(piece.id, (now) => ({ ...now, stack: { ...now.stack, [arrangement]: stack } }))
  }

  function move(event: PointerEvent) {
    const current = press.current
    if (current?.pointerId !== event.pointerId) return
    const { id, arrangement, start, grab } = current
    // Let go without being told, or the screen turned under the drag.
    if ((event.buttons & 1) === 0 || arrangementNow() !== arrangement) return up(event)
    if (!current.dragging && Math.hypot(event.clientX - start.x, event.clientY - start.y) <= DRAG_AFTER) return
    current.dragging = true

    const point = onBoard(event, arrangement)
    const centre = clampToBoard({ x: point.x - grab.x, y: point.y - grab.y }, boardSize(board, arrangement))
    change(id, (now) => ({ ...now, moved: { ...now.moved, [arrangement]: centre } }))
  }

  function up(event: PointerEvent) {
    if (press.current?.pointerId !== event.pointerId) return
    dragged.current = press.current.dragging
    press.current = null
  }

  function unpin(piece: Piece, pin: HTMLElement) {
    if (press.current?.id === piece.id) press.current = null
    const item = pin.closest('[data-piece]')!
    const top = Math.min(item.getBoundingClientRect().top, pin.getBoundingClientRect().top)
    const unit = boardElement.current!.getBoundingClientRect().width / boardSize(board, arrangementNow()).width
    const falling = fall(top, window.innerHeight, unit)
    change(piece.id, (now) => ({ ...now, falling }))
  }

  /** The click that ends a drag opens nothing. One from the keyboard is not part of a drag. */
  function click(event: MouseEvent) {
    if (dragged.current && event.detail !== 0) {
      event.preventDefault()
      event.stopPropagation()
    }
    dragged.current = false
  }

  return {
    /** Over every piece, as Liz left them. */
    headerStack: { desktop: order.desktop.size + 1, phone: order.phone.size + 1 },
    /** Nothing for a piece that has fallen away. */
    propsFor(piece: Piece): BoardPieceProps | undefined {
      const changed = changes.get(piece.id)
      if (changed?.gone) return undefined
      return {
        piece,
        stack: { desktop: order.desktop.get(piece.id), phone: order.phone.get(piece.id), ...changed?.stack },
        moved: changed?.moved,
        falling: changed?.falling,
        onFallen: () => change(piece.id, (now) => ({ ...now, gone: true })),
        onUnpin: (pin) => unpin(piece, pin),
        handlers:
          piece.kind === 'item'
            ? {
                onPointerDown: (event) => down(piece, event),
                onPointerMove: move,
                onPointerUp: up,
                onPointerCancel: up,
                onLostPointerCapture: up,
                onClickCapture: click,
              }
            : undefined,
      }
    },
  }
}
