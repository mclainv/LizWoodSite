// What a mouse, a trackpad and fingers do to the pieces of one Arrangement.
import { useEffect, useEffectEvent, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { DESKTOP_BOARD, PHONE_WIDTH, toBoard, type Point } from '../board/coordinates.ts'
import { frameOf, type Frame, type Part } from '../board/frame.ts'
import type { ArrangementName } from '../content/board.ts'
import { moveTo, under, type DeskPiece, type Move } from './desk.ts'
import { moveFrame, pinchFrame, resizeFrame, turnFrame, type Corner } from './geometry.ts'
import { isSeen } from './seen.ts'

/** The smallest a corner makes a picture and a Pin, in Board units. */
const LEAST = { piece: 24, pin: 10 }
/** Screen px before a press is a drag. */
const DRAG_AFTER = 4
/** Screen px a press may miss a picture by. */
const MISS = { mouse: 4, finger: 10 }
/** A finger on a piece that is not picked scrolls, unless it stays still this long (ms) or pulls sideways this far (px). */
const HOLD = 280
const PULL = 9
/** Screen px from the top or bottom edge where dragging also scrolls, and how far for each frame. */
const EDGE = 60
const EDGE_STEP = 10

export const CORNERS: Record<string, Corner> = {
  'top left': [-1, -1], 'top right': [1, -1], 'bottom right': [1, 1], 'bottom left': [-1, 1],
}

/** What the gestures lead to. */
export type Gestures = {
  /** `under` is everything under the press, front to back. */
  pick: (id: string, under: string[]) => void
  letGo: () => void
  workOn: (part: Part) => void
  /** A gesture on its way, or undefined when it is given up. */
  show: (move: Move | undefined) => void
  /** The gesture is over: one step of undo. */
  done: (label: string, move: Move) => void
}

type Gesture = {
  label: string
  piece: DeskPiece
  part: Part
  /** One finger or two, by pointer id. */
  fingers: number[]
  start: Point
  frame: (now: Point[], shift: boolean) => Frame
  /** Set once it is more than a press. */
  move?: Move
  /** What letting go does when nothing moved. */
  press?: () => void
}

type Waiting = { pointerId: number; start: Point; timer: ReturnType<typeof setTimeout>; pick: () => DeskPiece }

export function useHands({ arrangement, pieces, picked, part, desk, note, stage, scroller, sheet }: {
  arrangement: ArrangementName
  pieces: DeskPiece[]
  /** The piece picked in this Arrangement. */
  picked: DeskPiece | undefined
  part: Part
  desk: Gestures
  /** A press on the Header or the Credit, in Board units. */
  note: (at: Point) => void
  /** The window onto the Board, what scrolls in it, and the Board. */
  stage: RefObject<HTMLElement | null>
  scroller: RefObject<HTMLElement | null>
  sheet: RefObject<HTMLElement | null>
}) {
  /** Where each finger that is down is now, on the screen. */
  const fingers = useRef(new Map<number, Point>())
  const gesture = useRef<Gesture>(undefined)
  const waiting = useRef<Waiting>(undefined)
  const scrolling = useRef(0)

  function onBoard(point: Point): Point {
    return toBoard(point, sheet.current!.getBoundingClientRect(), arrangement === 'desktop' ? DESKTOP_BOARD.width : PHONE_WIDTH)
  }

  /** Everything at a point of the screen, front to back. */
  function find(point: Point, miss: number): string[] {
    const at = onBoard(point)
    const slop = miss / (sheet.current!.getBoundingClientRect().width / (arrangement === 'desktop' ? DESKTOP_BOARD.width : PHONE_WIDTH))
    const images = new Map(
      [...sheet.current!.querySelectorAll<HTMLElement>('[data-piece]')].map((element) => [
        element.dataset.piece,
        element.querySelector('img'),
      ]),
    )
    const found = under(pieces, arrangement, at, slop, (id, share, near) => {
      const image = images.get(id)
      const piece = pieces.find((one) => one.id === id)!
      return !image || isSeen(image, (piece.spots[arrangement]?.picture ?? piece.picture).file, share, near)
    })
    // Between the letters of a Label, with nothing else there, the Label is meant.
    return found.length > 0 ? found : under(pieces, arrangement, at, 0)
  }

  function begin(next: Omit<Gesture, 'fingers' | 'start'>, pointerIds: number[]) {
    gesture.current = { ...next, fingers: pointerIds, start: fingers.current.get(pointerIds[0]!)! }
    // So that it goes on outside the stage, and outside the window.
    for (const id of pointerIds) if (stage.current!.isConnected) stage.current!.setPointerCapture(id)
  }

  function drag(pointerId: number, piece: DeskPiece, its: Part, handle: string, press?: () => void) {
    const start = frameOf(piece, arrangement, its)
    const from = onBoard(fingers.current.get(pointerId)!)
    const corner = CORNERS[handle]
    const name = its === 'pin' ? ' the Pin' : ''
    const [label, frame]: [string, Gesture['frame']] = corner
      ? [`resize${name}`, ([to]) => resizeFrame(start, corner, from, to!, LEAST[its])]
      : handle === 'turn'
        ? [`turn${name}`, ([to], shift) => turnFrame(start, from, to!, shift)]
        : [`move${name}`, ([to]) => moveFrame(start, from, to!)]
    begin({ label, piece, part: its, frame, press }, [pointerId])
  }

  /** Two fingers work the picked piece, wherever on the Board they are. What one had already done stays. */
  function pinch(piece: DeskPiece) {
    const ids = [...fingers.current.keys()]
    const now = () => ids.map((id) => onBoard(fingers.current.get(id)!)) as [Point, Point]
    const start = frameOf(piece, arrangement, part)
    const from = now()
    // As it was before the first finger, so that all of it is one step.
    const before = gesture.current?.piece ?? piece
    begin({ label: part === 'pin' ? 'move the Pin' : 'move', piece: before, part, frame: () => pinchFrame(start, from, now(), LEAST[part]) }, ids)
  }

  function stopWaiting() {
    clearTimeout(waiting.current?.timer)
    waiting.current = undefined
  }

  /** A finger on a piece that isn't picked: a tap picks it, a hold or a pull sideways lifts it, a swipe scrolls. */
  function wait(pointerId: number, pick: () => DeskPiece) {
    const lift = () => {
      stopWaiting()
      navigator.vibrate?.(12)
      drag(pointerId, pick(), 'piece', 'move')
    }
    waiting.current = { pointerId, start: fingers.current.get(pointerId)!, timer: setTimeout(lift, HOLD), pick }
  }

  function onPointerDown(event: ReactPointerEvent) {
    const { pointerId, pointerType } = event
    const target = event.target as Element
    const isMouse = pointerType === 'mouse'
    if ((isMouse && event.button !== 0) || target.closest('[data-tools]')) return
    const point = { x: event.clientX, y: event.clientY }
    fingers.current.set(pointerId, point)
    if (fingers.current.size > 1) {
      stopWaiting()
      if (fingers.current.size === 2 && picked) pinch(picked)
      return
    }

    const found = find(point, isMouse ? MISS.mouse : MISS.finger)
    if (picked) {
      const handle = target.closest<HTMLElement>('[data-handle]')?.dataset.handle
      if (handle) return drag(pointerId, picked, part, handle)
      if (target.closest('[data-pin]')) {
        desk.workOn('pin')
        return drag(pointerId, picked, 'pin', 'move')
      }
      // Anywhere within its outline, so that it can be dragged where others cover it.
      if (found.includes(picked.id) || target.closest('[data-body]')) {
        if (part === 'pin') desk.workOn('piece')
        const below = found[(found.indexOf(picked.id) + 1) % found.length]
        return drag(pointerId, picked, 'piece', 'move', () => below && below !== picked.id && desk.pick(below, found))
      }
    }

    const top = pieces.find((piece) => piece.id === found[0])
    if (!top) {
      if (onShared(point)) note(onBoard(point))
      else desk.letGo()
      return
    }
    const pick = () => {
      desk.pick(top.id, found)
      return top
    }
    if (isMouse) drag(pointerId, pick(), 'piece', 'move')
    else wait(pointerId, pick)
  }

  /** Whether the logo, a sign or the Credit is at this point of the screen. */
  function onShared({ x, y }: Point) {
    return [...sheet.current!.querySelectorAll('header img, footer img')].some((image) => {
      const { left, top, right, bottom } = image.getBoundingClientRect()
      return x >= left && x <= right && y >= top && y <= bottom
    })
  }

  function follow(shift: boolean) {
    const now = gesture.current!
    const to = now.frame(now.fingers.map((id) => onBoard(fingers.current.get(id)!)), shift)
    now.move = moveTo(now.piece, arrangement, now.part, to)
    desk.show(now.move)
  }

  /** While a drag is held at the top or bottom edge, the Board scrolls under it. */
  function scrollAtEdge() {
    cancelAnimationFrame(scrolling.current)
    const now = gesture.current
    const [at] = now?.fingers.length === 1 ? [fingers.current.get(now.fingers[0]!)] : []
    if (!now?.move || !at) return
    const { top, bottom } = stage.current!.getBoundingClientRect()
    const step = at.y < top + EDGE ? -EDGE_STEP : at.y > bottom - EDGE ? EDGE_STEP : 0
    const before = scroller.current!.scrollTop
    if (step === 0) return
    scroller.current!.scrollBy(0, step)
    if (scroller.current!.scrollTop === before) return
    follow(false)
    scrolling.current = requestAnimationFrame(scrollAtEdge)
  }

  const onMove = useEffectEvent((event: PointerEvent) => {
    if (!fingers.current.has(event.pointerId)) return
    const point = { x: event.clientX, y: event.clientY }
    fingers.current.set(event.pointerId, point)

    const lifting = waiting.current
    if (lifting?.pointerId === event.pointerId) {
      const [across, down] = [Math.abs(point.x - lifting.start.x), Math.abs(point.y - lifting.start.y)]
      if (Math.hypot(across, down) <= PULL) return
      stopWaiting()
      if (across > 1.3 * down) drag(event.pointerId, lifting.pick(), 'piece', 'move')
      return
    }

    const now = gesture.current
    if (!now?.fingers.includes(event.pointerId)) return
    const travelled = Math.hypot(point.x - now.start.x, point.y - now.start.y)
    if (!now.move && now.fingers.length === 1 && travelled <= DRAG_AFTER) return
    follow(event.shiftKey)
    scrollAtEdge()
  })

  const onUp = useEffectEvent((event: PointerEvent) => {
    if (!fingers.current.delete(event.pointerId)) return
    const cancelled = event.type === 'pointercancel'
    if (waiting.current?.pointerId === event.pointerId) {
      const { pick } = waiting.current
      stopWaiting()
      if (!cancelled) pick()
    }
    const now = gesture.current
    if (!now?.fingers.includes(event.pointerId)) return
    gesture.current = undefined
    if (now.move) desk.done(now.label, now.move)
    else if (!cancelled) now.press?.()
  })

  const giveUp = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !gesture.current?.move) return
    event.stopPropagation()
    gesture.current = undefined
    desk.show(undefined)
  })

  // The browser would scroll under a finger that has lifted a piece, or zoom the page under two.
  const onTouch = useEffectEvent((event: TouchEvent) => {
    if ((gesture.current || (picked && event.touches.length > 1)) && event.cancelable) event.preventDefault()
  })

  useEffect(() => {
    const element = scroller.current!
    // On the window, because what was pressed may be gone before the finger is lifted.
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('keydown', giveUp, { capture: true })
    element.addEventListener('touchstart', onTouch, { passive: false })
    element.addEventListener('touchmove', onTouch, { passive: false })
    return () => {
      clearTimeout(waiting.current?.timer)
      cancelAnimationFrame(scrolling.current)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('keydown', giveUp, { capture: true })
      element.removeEventListener('touchstart', onTouch)
      element.removeEventListener('touchmove', onTouch)
    }
  }, [scroller])

  return { onPointerDown }
}
