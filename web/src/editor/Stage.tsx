// One Arrangement of a Board on the desk: drawn as visitors see it, with what
// it takes to work the picked piece over it.
import { memo, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { BoardPiece } from '../board/BoardPiece.tsx'
import { Credit, Header } from '../board/Header.tsx'
import { DESKTOP_BOARD, PHONE_WIDTH, phoneHeight, pictureIn, stackOrder, type Point } from '../board/coordinates.ts'
import { frameOf, type Frame, type Part } from '../board/frame.ts'
import type { ArrangementName } from '../content/board.ts'
import { sized } from '../content/media-path.ts'
import { nameOf, shownAt, type DeskPiece } from './desk.ts'
import { boxOf, type Box } from './geometry.ts'
import { Icon } from './Icon.tsx'
import { CORNERS, useHands, type Gestures } from './useHands.ts'
import { useZoom } from './useZoom.ts'
import styles from './editor.module.css'

type Props = {
  arrangement: ArrangementName
  /** With the gesture on its way. */
  pieces: DeskPiece[]
  /** The piece picked, and in which Arrangement it is being worked. */
  picked?: { piece: DeskPiece; in: ArrangementName; part: Part }
  /** What the piece was picked by, if not by a press here. */
  brought?: object
  /** A gesture is on its way, in either Arrangement. */
  busy: boolean
  desk: Gestures
  /** Room round the Board, in px. */
  pad: number
  /** The most px a Board unit is drawn at, before zooming. */
  most?: number
  zoom: number
  onZoom: (zoom: number) => void
  /** Beside the piece: the row of tools, and what the open one shows. */
  tools?: ReactNode
  opened?: ReactNode
}

const NOTE = 'The logo, the two signs and the credit are the same on every Board. Ask your developer to change them.'

export function Stage({ arrangement, pieces, picked, brought, busy, desk, pad, most = Infinity, zoom, onZoom, tools, opened }: Props) {
  const stage = useRef<HTMLElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const room = useRoom(stage)
  const [note, setNote] = useState<Point>()

  const isPhone = arrangement === 'phone'
  const height = useHeight(isPhone ? phoneHeight(pieces) : DESKTOP_BOARD.height, busy)
  const size = isPhone ? { width: PHONE_WIDTH, height } : DESKTOP_BOARD
  const across = (room.width - 2 * pad) / size.width
  const fits = isPhone ? across : Math.min(across, (room.height - 2 * pad) / size.height)
  const unit = Math.max(0, Math.min(fits, most)) * zoom

  const here = picked?.piece.spots[arrangement] ? picked.piece : undefined
  const mine = picked?.in === arrangement ? here : undefined
  const part = picked?.part ?? 'piece'
  useZoom({ zoom, onZoom, unit, scroller, sheet })
  const { onPointerDown } = useHands({
    arrangement, pieces, picked: mine, part, desk, note: setNote, stage, scroller, sheet,
  })

  // The piece picked in the other view is brought into sight in this one.
  const twin = here && !mine ? here : undefined
  const twinId = twin?.id
  useLayoutEffect(() => {
    const element = scroller.current!
    const y = twin && frameOf(twin, arrangement, 'piece').y * unit
    if (y !== undefined) element.scrollTo({ top: y - element.clientHeight / 2, behavior: 'smooth' })
    // Only when another is picked, not while it moves.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [twinId])
  // So is one that was brought here picked, once the Board is drawn.
  const drawn = unit > 0
  useLayoutEffect(() => {
    if (mine && drawn) scroller.current!.scrollTo({ top: frameOf(mine, arrangement, 'piece').y * unit - scroller.current!.clientHeight / 2 })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [drawn, brought])

  const boxStyle = ({ left, top, right, bottom }: Box): CSSProperties => ({
    left: left * unit, top: top * unit, width: (right - left) * unit, height: (bottom - top) * unit,
  })

  return (
    <section
      ref={stage}
      className={styles.stage}
      aria-label={isPhone ? 'The Board on a phone' : 'The Board on a computer'}
      data-stage={arrangement}
      data-busy={busy || undefined}
    >
      <div ref={scroller} className={styles.scroller}>
        <div className={styles.pad} style={{ padding: pad }}>
          <div
            ref={sheet}
            className={styles.drawn}
            style={{ width: size.width * unit, height: size.height * unit }}
            onPointerDown={(event) => {
              setNote(undefined)
              onPointerDown(event)
            }}
            onContextMenu={(event) => event.preventDefault()}
          >
            {unit > 0 && <Drawing arrangement={arrangement} pieces={pieces} unit={unit} height={size.height} />}
            {pieces.map(
              (piece) =>
                piece.waiting.includes(arrangement) && (
                  <div key={piece.id} className={styles.waiting} style={boxStyle(boxOf(frameOf(piece, arrangement, 'piece')))}>
                    <button type="button" data-tools onClick={() => desk.pick(piece.id, [piece.id])} aria-label={`${nameOf(piece)}: not placed yet`}>
                      Not placed yet
                    </button>
                  </div>
                ),
            )}
            {twin && <div className={styles.twin} data-twin={twin.id} style={boxStyle(boxOf(frameOf(twin, arrangement, 'piece')))} />}
            {mine && drawn && <Handles piece={mine} arrangement={arrangement} part={part} unit={unit} />}
            {mine && drawn && tools && (
              <Beside piece={mine} arrangement={arrangement} unit={unit} stage={stage} sheet={sheet} tools={tools} opened={opened} />
            )}
            {note && (
              <p className={styles.note} data-tools style={{ left: Math.min(Math.max(note.x, 150 / unit), size.width - 150 / unit) * unit, top: note.y * unit + 16 }}>
                {NOTE}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

/** The Board as visitors see it. Nothing in it can be pressed or read out: what the Editor lays over it can. */
function Drawing({ arrangement, pieces, unit, height }: {
  arrangement: ArrangementName
  pieces: DeskPiece[]
  unit: number
  height: number
}) {
  const order = stackOrder(pieces, arrangement)
  const front = { desktop: order.size + 1, phone: order.size + 1 }
  return (
    <div className={styles.board} data-board={arrangement} style={{ '--u': `${unit}px` } as CSSProperties} inert>
      <Header stack={front} only={arrangement} />
      {pieces.map((piece) => {
        const stack = order.get(piece.id)
        return stack && <DrawnPiece key={piece.id} piece={piece} arrangement={arrangement} stack={stack} />
      })}
      <Credit stack={front} only={arrangement} phoneHeight={height} />
    </div>
  )
}

/** Drawn again only when it changes, so that a drag moves one piece and not sixty. */
const DrawnPiece = memo(function DrawnPiece({ piece, arrangement, stack }: {
  piece: DeskPiece
  arrangement: ArrangementName
  stack: number
}) {
  return <BoardPiece piece={shownAt(piece, arrangement)!} stack={{ desktop: stack, phone: stack }} />
})

const frameStyle = ({ x, y, width, height, rotation }: Frame, unit: number): CSSProperties => ({
  left: x * unit, top: y * unit, width: width * unit, height: height * unit, rotate: `${rotation}deg`,
})

/** The outline of what is being worked, with its handles, and the spot that takes hold of the Pin. */
function Handles({ piece, arrangement, part, unit }: { piece: DeskPiece; arrangement: ArrangementName; part: Part; unit: number }) {
  const frame = frameOf(piece, arrangement, part)
  const pin = part === 'piece' && piece.pin ? frameOf(piece, arrangement, 'pin') : undefined
  // Large enough to take hold of, however small the Pin.
  const grown = pin && { ...pin, width: Math.max(pin.width + 8 / unit, 24 / unit), height: Math.max(pin.height + 8 / unit, 24 / unit) }
  return (
    <>
      <div className={styles.picked} data-picked={piece.id} data-part={part} style={frameStyle(frame, unit)}>
        {part === 'piece' && (
          <>
            {/* Where it is covered, it shows faintly. */}
            <img {...sized(pictureIn(piece, arrangement), `${Math.round(frame.width * unit)}px`)} alt="" draggable={false} />
            <div className={styles.body} data-body />
          </>
        )}
        {Object.entries(CORNERS).map(([name, [x, y]]) => (
          <i key={name} className={styles.corner} data-handle={name} style={{ left: `${50 + 50 * x}%`, top: `${50 + 50 * y}%` }} />
        ))}
        <b className={styles.turn} data-handle="turn">
          <Icon name="turn" />
        </b>
      </div>
      {grown && <div className={styles.pinSpot} data-pin title="Change the Pin" style={frameStyle(grown, unit)} />}
    </>
  )
}

/**
 * The row of tools above the piece, and what the open one shows to its roomier
 * side: always inside the window, and never over the piece.
 */
function Beside({ piece, arrangement, unit, stage, sheet, tools, opened }: {
  piece: DeskPiece
  arrangement: ArrangementName
  unit: number
  stage: React.RefObject<HTMLElement | null>
  sheet: React.RefObject<HTMLElement | null>
  tools: ReactNode
  opened: ReactNode
}) {
  const row = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  // Measured, so after every drawing.
  useLayoutEffect(() => {
    const view = stage.current!.getBoundingClientRect()
    const board = sheet.current!.getBoundingClientRect()
    const place = (element: HTMLElement, left: number, top: number) => {
      const within = (value: number, start: number, end: number) => Math.max(start + 8, Math.min(value, end - 8))
      element.style.left = `${within(left, view.left - board.left, view.right - board.left - element.offsetWidth)}px`
      element.style.top = `${within(top, view.top - board.top, view.bottom - board.top - element.offsetHeight)}px`
    }
    const box = boxOf(frameOf(piece, arrangement, 'piece'))
    const [left, top, right, bottom] = [box.left * unit, box.top * unit, box.right * unit, box.bottom * unit]

    const tall = row.current!.offsetHeight
    // Below only when there is no room above: the handle that turns it is there.
    const above = board.top + top - tall - 14 >= view.top + 8
    place(row.current!, (left + right) / 2 - row.current!.offsetWidth / 2, above ? top - tall - 14 : bottom + 52)
    if (!panel.current) return

    const width = panel.current.offsetWidth
    const onRight = view.right - (board.left + right) > board.left + left - view.left
    place(panel.current, onRight ? right + 30 : left - 30 - width, top - 6)
    const [one, other] = [panel.current.getBoundingClientRect(), row.current!.getBoundingClientRect()]
    const overlaps = one.left < other.right && one.right > other.left && one.top < other.bottom && one.bottom > other.top
    if (overlaps) place(panel.current, onRight ? right + 30 : left - 30 - width, above ? top + 8 : top - panel.current.offsetHeight)
  })
  return (
    <>
      <div ref={row} className={styles.floating} data-tools>
        {tools}
      </div>
      {opened && (
        <div ref={panel} className={`${styles.floating} ${styles.panel}`} data-tools>
          {opened}
        </div>
      )}
    </>
  )
}

/** The size of an element as it is now. */
function useRoom(element: React.RefObject<HTMLElement | null>) {
  const [room, setRoom] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const measure = () => setRoom({ width: element.current!.clientWidth, height: element.current!.clientHeight })
    measure()
    const watcher = new ResizeObserver(measure)
    watcher.observe(element.current!)
    return () => watcher.disconnect()
  }, [element])
  return room
}

/** A phone Board follows its lowest piece, but only gets shorter once that is let go: it must not move under the finger. */
function useHeight(height: number, busy: boolean): number {
  const [tallest, setTallest] = useState(height)
  const shown = busy ? Math.max(tallest, height) : height
  if (shown !== tallest) setTallest(shown)
  return shown
}
