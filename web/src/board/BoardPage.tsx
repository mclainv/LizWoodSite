import { useRef, type CSSProperties } from 'react'
import type { Board } from '../content/board.ts'
import { BoardPiece } from './BoardPiece.tsx'
import { Credit, Header } from './Header.tsx'
import { DESKTOP_BOARD, PHONE_WIDTH, phoneHeight } from './coordinates.ts'
import { useVisit } from './useVisit.ts'
import styles from './board.module.css'

/** The page of the Home, About or a Category's Board. */
export function BoardPage({ title, board }: { title: string; board: Board }) {
  return (
    <main className={styles.screen}>
      <div className={styles.paper} />
      <h1 className={styles.title}>{title}</h1>
      <Corkboard key={board.path} board={board} />
    </main>
  )
}

/** One visit to a Board. Whatever the visitor changes lasts as long as this does. */
function Corkboard({ board }: { board: Board }) {
  const element = useRef<HTMLDivElement>(null)
  const visit = useVisit(board, element)
  const height = phoneHeight(board.pieces)
  const sizes = {
    '--desktop-width': DESKTOP_BOARD.width,
    '--desktop-height': DESKTOP_BOARD.height,
    '--phone-width': PHONE_WIDTH,
    '--phone-height': height,
  } as CSSProperties
  return (
    <div ref={element} className={styles.board} style={sizes}>
      <Header stack={visit.headerStack} />
      {board.pieces.map((piece) => (
        <BoardPiece key={piece.id} {...visit.propsFor(piece)} />
      ))}
      <Credit stack={visit.headerStack} phoneHeight={height} />
    </div>
  )
}
