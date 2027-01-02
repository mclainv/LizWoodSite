import { useRef, useState, type CSSProperties } from 'react'
import type { Board } from '../content/board.ts'
import { useFetchAhead } from '../project/fetch-ahead.ts'
import { BoardPiece } from './BoardPiece.tsx'
import { Credit, Header } from './Header.tsx'
import { DESKTOP_BOARD, PHONE_WIDTH, phoneHeight } from './coordinates.ts'
import { useVisit } from './useVisit.ts'
import styles from './board.module.css'

/** The page of the Home, About or a Category's Board. */
export function BoardPage({ title, board }: { title: string; board: Board }) {
  /** Counts the times the Board has been reset, which the logo does on Home. */
  const [resets, setResets] = useState(0)
  return (
    <main className={styles.screen}>
      <div className={styles.paper} data-paper />
      <h1 className={styles.title}>{title}</h1>
      <Corkboard
        key={`${board.path} ${resets}`}
        board={board}
        onLogo={board.path === '/' ? () => setResets((count) => count + 1) : undefined}
      />
    </main>
  )
}

/** One visit to a Board. Whatever the visitor changes lasts as long as this does. */
function Corkboard({ board, onLogo }: { board: Board; onLogo?: () => void }) {
  const element = useRef<HTMLDivElement>(null)
  const visit = useVisit(board, element)
  useFetchAhead(board, element)
  const height = phoneHeight(board.pieces)
  const sizes = {
    '--desktop-width': DESKTOP_BOARD.width,
    '--desktop-height': DESKTOP_BOARD.height,
    '--phone-width': PHONE_WIDTH,
    '--phone-height': height,
  } as CSSProperties
  return (
    <div {...visit.handlers} ref={element} className={styles.board} style={sizes}>
      <Header stack={visit.headerStack} onLogo={onLogo} />
      {board.pieces.map((piece) => {
        const props = visit.propsFor(piece)
        return props && <BoardPiece key={piece.id} {...props} />
      })}
      <Credit stack={visit.headerStack} phoneHeight={height} />
    </div>
  )
}
