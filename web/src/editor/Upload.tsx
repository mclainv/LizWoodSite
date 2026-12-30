// The button that takes files, and what became of them, right under it.
import { useSyncExternalStore, type ReactNode } from 'react'
import type { Uploaded } from '../server/upload.ts'
import { PICTURES, VIDEO } from './accepted.ts'
import type { Uploads } from './uploads.ts'
import styles from './editor.module.css'

// By name, so that an iPhone turns its own photos into JPEGs.
const pictures = Object.keys(PICTURES).join(',')

export const useGoing = (uploads: Uploads) => useSyncExternalStore(uploads.subscribe, uploads.getSnapshot)

/** `gallery`: takes several, and videos too. */
export function Upload({ uploads, place, gallery = false, main = false, onFile, children }: {
  uploads: Uploads
  /** What the files are for. Each place takes its own, one after the other. */
  place: string
  gallery?: boolean
  main?: boolean
  onFile: (file: Uploaded['file']) => void
  children: ReactNode
}) {
  const going = useGoing(uploads).get(place)
  const busy = going !== undefined && going.at > 0
  const several = going !== undefined && going.count > 1
  return (
    <div className={styles.upload}>
      <label className={`${styles.button} ${main ? styles.main : ''} ${styles.choose}`} data-busy={busy || undefined}>
        <input
          data-first={main || undefined}
          type="file"
          accept={gallery ? `${pictures},${VIDEO}` : pictures}
          multiple={gallery}
          disabled={busy}
          onChange={(event) => {
            void uploads.start(place, [...(event.target.files ?? [])], { videos: gallery }, onFile)
            event.target.value = ''
          }}
        />
        <span>{busy ? `Adding${several ? ` ${going.at} of ${going.count}` : ''}… ${Math.round(going.share * 100)}%` : children}</span>
      </label>
      {going && !busy && (
        <div className={styles.refused} role="alert">
          {going.refused.map(({ name, why }, i) => (
            <p key={i}>{several ? `${name}: ${why}` : why}</p>
          ))}
          {going.lost && (
            <p>
              {several ? 'Not all of them arrived.' : 'It didn’t arrive.'} You may be offline, or signed out.{' '}
              <button type="button" className={styles.button} onClick={() => void uploads.again(place)}>
                Try again
              </button>
            </p>
          )}
        </div>
      )}
    </div>
  )
}
