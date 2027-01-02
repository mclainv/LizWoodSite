// What a mouse and a finger do to a Board: which presses drag, scroll, open or
// unpin. What is under them, and what a drag changes, is up to the Board.
import { useEffect, useRef, type MouseEvent, type PointerEvent, type RefObject } from 'react'
import type { ArrangementName } from '../content/board.ts'
import { arrangementNow, boardWidth, toBoard, type Point } from './coordinates.ts'
import { HOLD, meaning } from './finger.ts'
import { FINGER, type Pressed } from './pressed.ts'

/** What a press does to the pieces. Points are in Board units. */
export type Pieces = {
  /** What is pressed at a point, with the room a finger needs. */
  at: (point: Point, arrangement: ArrangementName, room: number) => Pressed | undefined
  /** Takes hold of an Item and answers with its centre. There is no taking hold of a Fixture. */
  take: (id: string, arrangement: ArrangementName, byFinger: boolean) => Point | undefined
  move: (id: string, arrangement: ArrangementName, centre: Point) => void
  letGo: (id: string, arrangement: ArrangementName) => void
}

type Press = {
  pointerId: number
  byFinger: boolean
  arrangement: ArrangementName
  /** Nothing on bare paper, or on a see-through part with nothing behind it. */
  on: Pressed | undefined
  /** Where it began and where it is now, on the screen. */
  start: Point
  now: Point
  /** False once it is over, and only the click that the browser may make of it is still to come. */
  isDown: boolean
  /** Runs while a finger may still lift what it is on. */
  hold?: ReturnType<typeof setTimeout>
  /** From the centre of the Item it has hold of to the pointer, in Board units. */
  grab?: Point
  /** It was more than a press, so it opens and unpins nothing. */
  dragged: boolean
}

/** Screen px a mouse moves before a press is a drag. */
const DRAG_AFTER = 5
/** This close to the top or bottom of the screen, in px, a held Item scrolls the Board along, faster towards the edge. */
const EDGE = 84
/** At the edge itself, in px a second. */
const FASTEST = 900

/** Answers with the handlers for the Board's own element. */
export function usePresses(boardElement: RefObject<HTMLElement | null>, pieces: Pieces) {
  const press = useRef<Press>(undefined)
  const scrolling = useRef(0)

  /** Its element, until it has fallen away. */
  const pieceOf = ({ id }: Pressed) => boardElement.current!.querySelector<HTMLElement>(`[data-piece="${CSS.escape(id)}"]`)

  /** A point of the screen on the Board as it is drawn now. */
  const onBoard = (point: Point, arrangement: ArrangementName) =>
    toBoard(point, boardElement.current!.getBoundingClientRect(), boardWidth(arrangement))

  function down(event: PointerEvent) {
    const byFinger = event.pointerType === 'touch'
    // A second finger: together they zoom. Once one has hold of an Item, it is the only one that counts.
    const isSecond = byFinger && !event.isPrimary
    if (press.current?.isDown && !(isSecond && press.current.grab)) over(press.current)
    if (isSecond) return
    press.current = undefined
    const target = event.target as Element
    // The Header and the Credit look after themselves.
    const isOurs = target === event.currentTarget || target.closest('[data-piece]')
    if (event.button !== 0 || !isOurs) return

    const arrangement = arrangementNow()
    const start = { x: event.clientX, y: event.clientY }
    const unit = boardElement.current!.getBoundingClientRect().width / boardWidth(arrangement)
    const on = pieces.at(onBoard(start, arrangement), arrangement, byFinger ? FINGER / unit : 0)
    const now: Press = {
      pointerId: event.pointerId, byFinger, arrangement, on, start, now: start, isDown: true, dragged: false,
    }
    press.current = now
    if (!on) return
    if (byFinger) {
      pieceOf(on)!.dataset.pressed = on.part
      now.hold = setTimeout(() => lift(now), HOLD)
    } else if (on.part === 'piece' && take(now)) {
      // Captured by what was pressed, not the box around it, so a click still reaches the link.
      const link = pieceOf(on)!.querySelector('a') ?? pieceOf(on)!
      ;(link.contains(target) ? target : link).setPointerCapture(event.pointerId)
    }
  }

  function take(now: Press): boolean {
    const centre = pieces.take(now.on!.id, now.arrangement, now.byFinger)
    if (!centre) return false
    const point = onBoard(now.now, now.arrangement)
    now.grab = { x: point.x - centre.x, y: point.y - centre.y }
    return true
  }

  /** A finger takes hold of what it is on. */
  function lift(now: Press) {
    stopWaiting(now)
    if (!take(now)) return
    now.dragged = true
    navigator.vibrate?.(12)
  }

  /** The finger isn't going to lift anything. */
  function stopWaiting(now: Press) {
    clearTimeout(now.hold)
    now.hold = undefined
    if (now.on) delete pieceOf(now.on)?.dataset.pressed
  }

  function move(event: PointerEvent) {
    const now = press.current
    if (!now?.isDown || now.pointerId !== event.pointerId) return
    // Let go without being told, or the screen turned under the drag.
    if ((event.buttons & 1) === 0 || arrangementNow() !== now.arrangement) return over(now)
    now.now = { x: event.clientX, y: event.clientY }

    if (now.hold) {
      const means = meaning(now.start, now.now, now.arrangement === 'phone')
      if (means === 'scroll') stopWaiting(now)
      if (means === 'lift') lift(now)
      return
    }
    if (!now.grab) return
    if (!now.dragged && Math.hypot(now.now.x - now.start.x, now.now.y - now.start.y) <= DRAG_AFTER) return
    now.dragged = true
    follow(now)
    if (now.byFinger && !scrolling.current) scrollAtEdge(performance.now())
  }

  function follow({ on, arrangement, grab, now }: Press) {
    const point = onBoard(now, arrangement)
    pieces.move(on!.id, arrangement, { x: point.x - grab!.x, y: point.y - grab!.y })
  }

  /** For as long as an Item is held near the top or bottom of the screen. */
  function scrollAtEdge(last: number) {
    scrolling.current = requestAnimationFrame((time) => {
      scrolling.current = 0
      const now = press.current
      if (!now?.isDown || !now.grab || now.arrangement !== 'phone') return
      const { offsetTop, height } = window.visualViewport!
      const [above, below] = [offsetTop + EDGE - now.now.y, now.now.y - (offsetTop + height - EDGE)]
      const into = Math.min(1, Math.max(above, below) / EDGE)
      if (into <= 0) return
      const before = window.scrollY
      window.scrollBy(0, ((above > below ? -1 : 1) * into * FASTEST * (time - last)) / 1000)
      if (window.scrollY !== before) follow(now)
      scrollAtEdge(time)
    })
  }

  function up(event: PointerEvent) {
    const now = press.current
    if (!now?.isDown || now.pointerId !== event.pointerId) return
    over(now)
    // The browser took it over, to scroll: no click will come of it.
    if (event.type === 'pointercancel') press.current = undefined
  }

  function over(now: Press) {
    now.isDown = false
    stopWaiting(now)
    if (now.grab) pieces.letGo(now.on!.id, now.arrangement)
  }

  /**
   * The browser clicks on whatever box is in front. This sends the click to what
   * was pressed instead, which is still a real link or button.
   */
  function click(event: MouseEvent) {
    const now = press.current
    press.current = undefined
    // From the keyboard or a screen reader, which name what they press.
    if (event.detail === 0 || !now) return
    const target = event.target as Element
    const { clientX, clientY, detail, ctrlKey, metaKey, shiftKey, altKey } = event
    // A mouse has to be let go on what it pressed. A finger rolls a little, and the browser has called it a tap.
    const end = now.byFinger ? now.on : pieces.at(onBoard({ x: clientX, y: clientY }, now.arrangement), now.arrangement, 0)
    const isPress = now.on && !now.dragged && end?.id === now.on.id && end.part === now.on.part
    const meant = isPress ? pieceOf(now.on!)?.querySelector(now.on!.part === 'pin' ? 'button' : 'a') : null
    if (meant?.contains(target) || (!now.on && !target.closest('[data-piece]'))) return

    event.preventDefault()
    event.stopPropagation()
    meant?.dispatchEvent(
      new window.MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX, clientY, detail, ctrlKey, metaKey, shiftKey, altKey }),
    )
  }

  useEffect(() => {
    const element = boardElement.current!
    // The browser would scroll under a finger that has lifted an Item. React can't listen in a way that stops it.
    const keepStill = (event: TouchEvent) => press.current?.isDown && press.current.grab && event.cancelable && event.preventDefault()
    element.addEventListener('touchmove', keepStill, { passive: false })
    return () => {
      element.removeEventListener('touchmove', keepStill)
      clearTimeout(press.current?.hold)
      cancelAnimationFrame(scrolling.current)
    }
  }, [boardElement])

  return {
    onPointerDown: down,
    onPointerMove: move,
    onPointerUp: up,
    onPointerCancel: up,
    onLostPointerCapture: up,
    onClickCapture: click,
    // An iPhone makes clicks only of taps on what listens for them, and a tap may be on no link at all.
    onClick: () => {},
    // Android's menu for a link, which would end the hold.
    onContextMenu: (event: MouseEvent) => press.current?.isDown && press.current.byFinger && event.preventDefault(),
  }
}
