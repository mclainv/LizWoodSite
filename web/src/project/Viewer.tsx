// The full-size viewer: one picture over the whole window, stepping through the
// Gallery's pictures by the arrows, the arrow keys or a swipe.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import arrow from '../assets/arrow.webp'
import board from '../board/board.module.css'
import type { Picture } from '../content/board.ts'
import { sized } from '../content/media-path.ts'
import { holdStill } from '../holdStill.ts'
import styles from './viewer.module.css'

/** The Description's dark lettering needs paper under it. */
export type ViewerPicture = { picture: Picture; alt: string; description: boolean }

/** A pull shorter than this springs back. */
const SWIPE = 56
/** A finger that moves no further than this has not moved. */
const SLIP = 8

type Gesture = { pointer: number; from: number; onPicture: boolean; moved: boolean }

type Props = { title: string; pictures: ViewerPicture[]; first: number; onClose: () => void }

export function Viewer({ title, pictures, first, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [at, setAt] = useState(first)
  /** The side the picture shown came in from, once one has been stepped to. */
  const [from, setFrom] = useState<'left' | 'right'>()
  /** How far the picture has been pulled aside. */
  const [pull, setPull] = useState(0)
  const gesture = useRef<Gesture>(null)

  useEffect(() => {
    dialog.current!.showModal()
    return holdStill(dialog.current!)
  }, [])

  const close = () => dialog.current!.close()

  function step(by: -1 | 1) {
    if (!pictures[at + by]) return
    setFrom(by > 0 ? 'right' : 'left')
    setAt(at + by)
  }

  function key(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft') step(-1)
    else if (event.key === 'ArrowRight') step(1)
    // The rest would scroll the page behind.
    else if (!['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
  }

  function down(event: PointerEvent) {
    // A second finger is a pinch, not a swipe.
    if (!event.isPrimary) {
      gesture.current = null
      return setPull(0)
    }
    if (event.button !== 0) return
    gesture.current = { pointer: event.pointerId, from: event.clientX, onPicture: event.target !== event.currentTarget, moved: false }
  }

  function move(event: PointerEvent) {
    const current = gesture.current
    if (current?.pointer !== event.pointerId) return
    const by = event.clientX - current.from
    if (!current.moved) {
      if (Math.abs(by) <= SLIP) return
      current.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    setPull(by)
  }

  function up(event: PointerEvent) {
    const current = gesture.current
    if (current?.pointer !== event.pointerId) return
    current.pointer = -1 // over, but the click that follows still asks about it
    setPull(0)
    const by = event.clientX - current.from
    if (current.moved && event.type === 'pointerup' && Math.abs(by) > SWIPE) step(by < 0 ? 1 : -1)
  }

  /** A press on the backdrop. On the click, so that nothing is left to fall through to the page. */
  function backdrop(event: MouseEvent) {
    const { onPicture, moved } = gesture.current ?? {}
    if (event.target === event.currentTarget && !onPicture && !moved) close()
  }

  return (
    <dialog ref={dialog} className={styles.viewer} aria-label={`${title}, full size`} onClose={onClose} onKeyDown={key}>
      {/* First, so that it takes the focus. */}
      <button type="button" className={styles.close} aria-label="Close" onClick={close}>
        ×
      </button>
      {/* Its keyboard twin is Escape. */}
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
      <div
        className={styles.stage}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={backdrop}
      >
        {pictures.map(
          ({ picture, alt, description }, i) =>
            // Its neighbours too, so that they are there when stepped to.
            Math.abs(i - at) <= 1 && (
              <img
                key={i}
                {...sized(picture, `(max-width: 759px) 100vw, min(94vw, ${Math.round((88 * picture.width) / picture.height)}vh)`)}
                alt={alt}
                className={description ? `${styles.picture} ${styles.description}` : styles.picture}
                style={{ '--ratio': picture.width / picture.height, translate: i === at ? `calc(-50% + ${pull}px) -50%` : undefined } as CSSProperties}
                data-shown={i === at || undefined}
                data-from={i === at ? from : undefined}
                draggable={false}
              />
            ),
        )}
      </div>
      {pictures.length > 1 && (
        <>
          {/* Not `disabled`, which would drop the focus, and the arrow keys with it. */}
          <button type="button" className={styles.previous} aria-label="Previous picture" aria-disabled={at === 0} onClick={() => step(-1)}>
            <img src={arrow} alt="" width={66} height={179} draggable={false} />
          </button>
          <button
            type="button"
            className={styles.next}
            aria-label="Next picture"
            aria-disabled={at === pictures.length - 1}
            onClick={() => step(1)}
          >
            <img src={arrow} alt="" width={66} height={179} draggable={false} />
          </button>
          <div className={styles.dots} aria-hidden="true">
            {pictures.map((_, i) => (
              <i key={i} data-on={i === at || undefined} />
            ))}
          </div>
        </>
      )}
      <output className={board.title}>
        {at + 1} of {pictures.length}
      </output>
    </dialog>
  )
}
