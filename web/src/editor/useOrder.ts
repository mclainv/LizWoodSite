import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { movedTo } from './projects.ts'

/** Px from the top or bottom edge where holding something also scrolls, and how far for each frame. */
const EDGE = 70
const STEP = 9

/**
 * Puts a list in another order by a grip on each thing: dragged by mouse or
 * finger, or moved by the arrow keys. What is held takes its new place as it
 * goes. Each thing has `data-id`, and is drawn at `order` in a CSS grid: moving
 * the elements themselves would make Safari let go of the finger.
 */
export function useOrder(ids: string[], onOrder: (ids: string[]) => void) {
  const [held, setHeld] = useState<{ id: string; ids: string[] }>()
  const list = useRef<HTMLUListElement>(null)
  const at = useRef({ x: 0, y: 0 })
  const now = held?.ids ?? ids

  const follow = useEffectEvent(() => {
    if (!held) return
    const { x, y } = at.current
    const over = document.elementsFromPoint(x, y).map((element) => element.closest<HTMLElement>('[data-id]')).find((one) => one && list.current?.contains(one))
    const id = over?.dataset.id
    if (!id || id === held.id) return
    // Drawn at once: the next move is measured on it, and a quick hand lets go before the next frame.
    flushSync(() => setHeld({ ...held, ids: movedTo(held.ids, held.id, held.ids.indexOf(id)) }))
  })
  const drop = useEffectEvent((keep: boolean) => {
    if (keep && held && held.ids.join() !== ids.join()) onOrder(held.ids)
    setHeld(undefined)
  })

  const holding = held !== undefined
  useEffect(() => {
    if (!holding) return
    const scroller = scrollerOf(list.current!)
    const start = at.current
    // Pressed near an edge, it stays put until the hand moves.
    let moved = false
    const move = (event: globalThis.PointerEvent) => {
      moved ||= Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6
      at.current = { x: event.clientX, y: event.clientY }
      follow()
    }
    const up = (event: globalThis.PointerEvent) => {
      move(event)
      drop(true)
    }
    const cancel = () => drop(false)
    let frame = requestAnimationFrame(function scroll() {
      const { top, bottom } = scroller.getBoundingClientRect()
      const { y } = at.current
      const by = !moved ? 0 : y < top + EDGE ? -STEP : y > bottom - EDGE ? STEP : 0
      if (by) {
        scroller.scrollBy(0, by)
        follow()
      }
      frame = requestAnimationFrame(scroll)
    })
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
    }
  }, [holding])

  return {
    list,
    held: held?.id,
    /** Where a thing is now, from 0. */
    placeOf: (id: string) => now.indexOf(id),
    grip: (id: string) => ({
      onPointerDown(event: PointerEvent) {
        if (event.button !== 0) return
        at.current = { x: event.clientX, y: event.clientY }
        setHeld({ id, ids })
      },
      onKeyDown(event: KeyboardEvent) {
        const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key]
        if (!by) return
        event.preventDefault()
        const next = movedTo(ids, id, ids.indexOf(id) + by)
        if (next.join() !== ids.join()) onOrder(next)
      },
    }),
  }
}

/** What scrolls `element`. */
function scrollerOf(element: HTMLElement): HTMLElement {
  const parent = element.parentElement
  if (!parent) return element
  return /auto|scroll/.test(getComputedStyle(parent).overflowY) ? parent : scrollerOf(parent)
}
