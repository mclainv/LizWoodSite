// Pinching on a trackpad zooms one view of a Board, round the pointer.
import { useEffect, useEffectEvent, useLayoutEffect, useRef, type RefObject } from 'react'

const MOST = 4
const limit = (zoom: number) => Math.min(Math.max(zoom, 1), MOST)

/** What Safari sends for a pinch, on a trackpad or with two fingers on a phone. */
type GestureEvent = UIEvent & { scale: number; clientX: number; clientY: number }

/** `unit` is how many px a Board unit is drawn at, zoom included. */
export function useZoom({ zoom, onZoom, unit, scroller, sheet }: {
  zoom: number
  onZoom: (zoom: number) => void
  unit: number
  scroller: RefObject<HTMLElement | null>
  sheet: RefObject<HTMLElement | null>
}) {
  /** The point of the Board to keep under the pointer, and where on the screen that is. */
  const hold = useRef<{ x: number; y: number; clientX: number; clientY: number }>(undefined)
  const startedAt = useRef(1)

  function zoomTo(wanted: number, { clientX, clientY }: { clientX: number; clientY: number }) {
    const next = limit(wanted)
    if (next === zoom) return
    const { left, top } = sheet.current!.getBoundingClientRect()
    hold.current = { x: (clientX - left) / unit, y: (clientY - top) / unit, clientX, clientY }
    onZoom(next)
  }

  useLayoutEffect(() => {
    if (!hold.current) return
    const { x, y, clientX, clientY } = hold.current
    hold.current = undefined
    const { left, top } = sheet.current!.getBoundingClientRect()
    scroller.current!.scrollBy(left + x * unit - clientX, top + y * unit - clientY)
  }, [unit, scroller, sheet])

  // Chrome and Firefox send a trackpad's pinch as a wheel with Ctrl held.
  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    zoomTo(zoom * Math.exp(-event.deltaY * 0.01), event)
  })
  const onStart = useEffectEvent((event: Event) => {
    event.preventDefault()
    startedAt.current = zoom
  })
  // On a phone two fingers work the picked piece instead.
  const onChange = useEffectEvent((event: Event) => {
    event.preventDefault()
    const { scale, clientX, clientY } = event as GestureEvent
    if (!window.matchMedia('(pointer: coarse)').matches) zoomTo(startedAt.current * scale, { clientX, clientY })
  })

  useEffect(() => {
    const element = scroller.current!
    element.addEventListener('wheel', onWheel, { passive: false })
    element.addEventListener('gesturestart', onStart)
    element.addEventListener('gesturechange', onChange)
    return () => {
      element.removeEventListener('wheel', onWheel)
      element.removeEventListener('gesturestart', onStart)
      element.removeEventListener('gesturechange', onChange)
    }
  }, [scroller])
}
