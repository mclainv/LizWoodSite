// The desk: a Board in both its Arrangements, and the piece that is picked.
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { PHONE_WIDTH, DESKTOP_BOARD, toBoard, type Point } from '../board/coordinates.ts'
import { frameOf, type Part } from '../board/frame.ts'
import type { ArrangementName } from '../content/board.ts'
import { newPiece, openInstead } from './add.ts'
import { AddSheet } from './AddSheet.tsx'
import { moveTo, piecesOn, restack, withMove, type DeskPiece, type Move, type Restack } from './desk.ts'
import type { Edits } from './edits.ts'
import type { Keeper, Kept } from './keeper.ts'
import type { FirstPick } from './places.ts'
import { Stage } from './Stage.tsx'
import { OpensChoice, Order, PinChoice, Tools, Under, Words, type Tool } from './Tools.tsx'
import type { Gestures } from './useHands.ts'
import styles from './editor.module.css'

type Picked = { id: string; in: ArrangementName; part: Part; under: string[] }

const STEPS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
}

/** The most px a Board unit is drawn at. */
const MOST = { desktop: 1.35, phone: 1 }

/** `children` take the place of the tools on a phone, while nothing is picked. */
export function Desk({ keeper, kept, board, title, phone, small, adding, onAdded, first, onFirst, children }: {
  keeper: Keeper
  kept: Kept
  board: string
  title: string
  /** Whether the phone view is open. */
  phone: boolean
  small: boolean
  /** Whether what can be added is being shown. */
  adding: boolean
  onAdded: () => void
  /** A piece of this Board to pick and bring into sight, as whoever led here asks. */
  first: FirstPick | undefined
  onFirst: () => void
  children: ReactNode
}) {
  const { draft, ready } = kept.data
  const [choice, setChoice] = useState<Picked>()
  const [tool, setTool] = useState<Tool | null>(null)
  const [brought, setBrought] = useState<FirstPick>()
  if (first && first !== brought) {
    setBrought(first)
    setChoice({ id: first.id, in: first.in, part: 'piece', under: [first.id] })
    setTool(first.tool ?? null)
  }
  const sayFirst = useEffectEvent(onFirst)
  useEffect(() => {
    if (first) sayFirst()
  }, [first])
  const [move, setMove] = useState<Move>()
  const [zoom, setZoom] = useState({ desktop: 1, phone: 1 })

  const stored = useMemo(() => piecesOn(draft, ready, board), [draft, ready, board])
  const pieces = move ? stored.map((piece) => (piece.id === move.id ? withMove(piece, move) : piece)) : stored

  const views: ArrangementName[] = small ? ['phone'] : phone ? ['desktop', 'phone'] : ['desktop']
  const piece = pieces.find(({ id }) => id === choice?.id)
  // Its view may have been closed, or the piece be gone.
  const view = choice && piece && (views.includes(choice.in) ? choice.in : views.find((name) => piece.spots[name]))
  const part = piece?.pin ? choice!.part : 'piece'
  const picked = piece && view && { piece, in: view, part }

  function letGo() {
    setChoice(undefined)
    setTool(null)
  }
  function open(next: Tool | null) {
    setTool(next)
    // With the Pin's tool open, the Pin is what the handles work.
    if (choice) setChoice({ ...choice, part: next === 'pin' ? 'pin' : 'piece' })
  }
  const change = (label: string, id: string, edits: Edits, join = false) => keeper.change(label, { kind: 'piece', id }, edits, { join })

  const gestures = (arrangement: ArrangementName): Gestures => ({
    pick(id, under) {
      if (id !== choice?.id) setTool(null)
      setChoice({ id, in: arrangement, part: 'piece', under })
    },
    letGo,
    workOn(next) {
      if (choice) setChoice({ ...choice, in: arrangement, part: next })
      if (tool === 'pin' && next === 'piece') setTool(null)
    },
    show: setMove,
    done(label, done) {
      setMove(undefined)
      change(label, done.id, done.edits)
    },
  })

  function remove(id: string) {
    letGo()
    keeper.remove('piece', id)
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!picked || move || event.ctrlKey || event.metaKey || event.altKey) return
    // The list of Boards has an Escape of its own.
    if (event.target instanceof Element && event.target.closest('dialog')) return
    // Escape leaves a field, whose words are kept as it goes.
    if (isTyping(event) && event.key !== 'Escape') return
    const { piece: its, in: arrangement } = picked
    const step = STEPS[event.key]
    if (step) {
      const by = event.shiftKey ? 10 : 1
      const frame = frameOf(its, arrangement, part)
      const to = { ...frame, x: frame.x + step[0] * by, y: frame.y + step[1] * by }
      change(part === 'pin' ? 'move the Pin' : 'move', its.id, moveTo(its, arrangement, part, to).edits, true)
    } else if (event.key === 'Delete' || event.key === 'Backspace') remove(its.id)
    else if (event.key === ']') order('forward')
    else if (event.key === '[') order('backward')
    else if (event.key === 'Escape') {
      if (tool || part === 'pin') open(null)
      else letGo()
    } else return
    event.preventDefault()
  })
  useEffect(() => {
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function order(how: Restack) {
    const edits = picked && restack(stored, picked.in, picked.piece.id, how)
    if (edits) change('change what is in front', picked!.piece.id, edits)
  }

  const row = picked && (
    <>
      <Under
        pieces={choice!.under.flatMap((id) => pieces.find((one) => one.id === id) ?? [])}
        picked={picked.piece.id}
        onPick={(id) => gestures(picked.in).pick(id, choice!.under)}
      />
      <Tools piece={picked.piece} open={tool} onOpen={open} onRemove={() => remove(picked.piece.id)} bare={!small && picked.in === 'phone'} />
    </>
  )
  const opened = picked && tool && (
    <div className={styles.opened}>
      {tool === 'order' && (
        <Order can={(how) => restack(stored, picked.in, picked.piece.id, how) !== undefined} onRestack={order} />
      )}
      {tool === 'pin' && picked.piece.pin && (
        <PinChoice
          pins={ready.filter((file) => file.ready === 'pin')}
          chosen={picked.piece.pin.picture.file}
          onChoose={(pin) => change('choose the Pin', picked.piece.id, { change: { piece: [{ id: picked.piece.id, pin_media_id: pin.id }] } })}
        />
      )}
      {tool === 'opens' && (
        <OpensChoice
          opens={picked.piece.opens}
          projects={draft.project}
          onChoose={(opens) => change('change what it opens', picked.piece.id, openInstead(picked.piece, opens, stored, ready))}
        />
      )}
      {tool === 'words' && (
        <Words
          key={picked.piece.id}
          value={picked.piece.alt}
          onSave={(alt) => change('describe', picked.piece.id, { change: { piece: [{ id: picked.piece.id, alt }] } }, true)}
        />
      )}
    </div>
  )

  /** Placed in the view she is working in, and picked there. */
  const add = adding && (
    <AddSheet
      title={title}
      ready={ready}
      small={small}
      onClose={onAdded}
      onAdd={(kind, file) => {
        const into = view ?? views[0]!
        // A whole Board has free paper. Of part of one, the middle is what she is looking at.
        const at = into === 'phone' || zoom[into] > 1 ? middleOf(into) : undefined
        const rows = newPiece(draft, ready, { board, kind, file, view: into, at })
        const { id } = rows.piece[0]!
        keeper.add('piece', rows)
        setChoice({ id, in: into, part: 'piece', under: [id] })
        setTool(null)
        onAdded()
      }}
    />
  )

  const stage = (arrangement: ArrangementName, rest: { pad: number; most?: number; tools?: ReactNode; opened?: ReactNode }) => (
    <Stage
      arrangement={arrangement}
      pieces={pieces}
      picked={picked}
      brought={brought}
      busy={move !== undefined}
      desk={gestures(arrangement)}
      zoom={zoom[arrangement]}
      onZoom={(next) => setZoom((now) => ({ ...now, [arrangement]: next }))}
      {...rest}
    />
  )

  if (small) {
    return (
      <>
        {stage('phone', { pad: 0 })}
        <footer className={styles.dock}>
          {opened}
          {row || children}
        </footer>
        {add}
      </>
    )
  }
  return (
    <>
      <section className={styles.view}>
        {phone && <h2>On a computer</h2>}
        {stage('desktop', { pad: 20, most: MOST.desktop, tools: row, opened })}
      </section>
      {phone && (
        <section className={`${styles.view} ${styles.phone}`}>
          <h2>On a phone</h2>
          {stage('phone', { pad: 10, most: MOST.phone, tools: row })}
          {picked?.in === 'phone' && opened && <Outside piece={picked.piece}>{opened}</Outside>}
        </section>
      )}
      {add}
    </>
  )
}

/** The point of a Board in the middle of its view. */
function middleOf(arrangement: ArrangementName): Point | undefined {
  const view = document.querySelector(`[data-stage="${arrangement}"]`)
  const drawn = view?.querySelector('[data-board]')?.getBoundingClientRect()
  if (!view || !drawn) return undefined
  const { left, top, width, height } = view.getBoundingClientRect()
  return toBoard({ x: left + width / 2, y: top + height / 2 }, drawn, arrangement === 'phone' ? PHONE_WIDTH : DESKTOP_BOARD.width)
}

/** Whether the keys are going into a field. */
export const isTyping = ({ target }: Event) => target instanceof Element && target.closest('input, textarea, select') !== null

/** What a tool shows for a piece in the phone view: just outside that narrow pane, level with the piece. */
function Outside({ piece, children }: { piece: DeskPiece; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  // Follows the piece, which may be scrolled or moved.
  useLayoutEffect(() => {
    const element = panel.current!
    const pane = element.parentElement!
    const place = () => {
      const top = pane.querySelector('[data-picked]')?.getBoundingClientRect().top ?? 0
      const within = pane.getBoundingClientRect()
      element.style.top = `${Math.max(8, Math.min(top - within.top, within.height - element.offsetHeight - 8))}px`
    }
    place()
    // Scrolling does not bubble.
    pane.addEventListener('scroll', place, { capture: true })
    return () => pane.removeEventListener('scroll', place, { capture: true })
  }, [piece, children])
  return (
    <div ref={panel} className={`${styles.floating} ${styles.panel} ${styles.outside}`}>
      {children}
    </div>
  )
}
