// Recently removed: what can still be put back.
import { useEffect, useState } from 'react'
import { mediaPath, sized } from '../content/media-path.ts'
import { boards } from './boards.ts'
import { Icon } from './Icon.tsx'
import type { Keeper, Kept } from './keeper.ts'
import { tellOf } from './removed.ts'
import styles from './editor.module.css'

export function RemovedPage({ keeper, kept: { data } }: { keeper: Keeper; kept: Kept }) {
  const [now] = useState(() => new Date())
  // Someone else may have removed something too.
  useEffect(() => void keeper.reread(), [keeper])
  return (
    <>
      <h1>Recently removed</h1>
      {data.removed.length === 0 ? (
        <p>Nothing here.</p>
      ) : (
        <ul className={styles.gone}>
          {data.removed.map((removal) => {
            const { name, what, when, face, first } = tellOf(removal, data, boards, now)
            return (
              <li key={removal.id}>
                <span className={styles.face}>
                  {face?.kind === 'image' && <img {...sized(face, '64px')} loading="lazy" alt="" draggable={false} />}
                  {face?.kind === 'video' && <video src={`${mediaPath(face.file)}#t=0.001`} preload="metadata" muted playsInline />}
                </span>
                <div>
                  <b>{name}</b>
                  <small>{what}</small>
                  <small>{when}</small>
                </div>
                {first ? (
                  <small>{first}</small>
                ) : (
                  <button type="button" className={styles.button} aria-label={`Put back ${name}`} onClick={() => keeper.putBack(removal)}>
                    <Icon name="undo" />
                    Put it back
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <p className={styles.hint}>What you remove stays here for 30 days after you publish. Need something older? Ask your developer.</p>
    </>
  )
}
