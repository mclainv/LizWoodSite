// What can be put on a Board: a picture of Liz's own, or a star or an arrow.
import { useEffect, useRef, useState } from 'react'
import type { Piece } from '../content/board.ts'
import { sized } from '../content/media-path.ts'
import type { ReadyFile } from '../server/editor-data.ts'
import type { Uploaded } from '../server/upload.ts'
import { lookAt } from './picture.ts'
import { send } from './send.ts'
import { Sheet } from './Sheet.tsx'
import { Upload, useGoing } from './Upload.tsx'
import { keepUploads } from './uploads.ts'
import styles from './editor.module.css'

const KINDS = [
  { kind: 'item', words: 'Pinned, visitors can move it' },
  { kind: 'label', words: 'Lettering, stays put' },
] as const

export function AddSheet({ title, ready, small, onAdd, onClose }: {
  /** Of the Board. */
  title: string
  ready: ReadyFile[]
  small: boolean
  onAdd: (kind: Piece['kind'], file: Uploaded['file'] | ReadyFile) => void
  onClose: () => void
}) {
  const [kind, setKind] = useState<Piece['kind']>('item')
  const [uploads] = useState(() => keepUploads({ lookAt, send }))
  const busy = (useGoing(uploads).get('board')?.at ?? 0) > 0
  // Closed meanwhile, it adds nothing.
  const open = useRef(true)
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  return (
    <Sheet title={`Add to ${title}`} onClose={onClose}>
      <h3>A picture from your {small ? 'phone' : 'computer'}</h3>
      <div className={styles.kinds}>
        {KINDS.map((one) => (
          <button key={one.kind} type="button" aria-pressed={kind === one.kind} disabled={busy} onClick={() => setKind(one.kind)}>
            {one.words}
          </button>
        ))}
      </div>
      <Upload uploads={uploads} place="board" main onFile={(file) => open.current && onAdd(kind, file)}>
        Choose a picture
      </Upload>

      <h3>A star or an arrow</h3>
      <div className={styles.pins}>
        {(['star', 'arrow'] as const).flatMap((sort) =>
          ready
            .filter((file) => file.ready === sort)
            .map((file, i) => (
              <button key={file.id} type="button" aria-label={`${sort === 'star' ? 'Star' : 'Arrow'} ${i + 1}`} disabled={busy} onClick={() => onAdd('decoration', file)}>
                <img {...sized(file, '34px')} alt="" draggable={false} />
              </button>
            )),
        )}
      </div>
    </Sheet>
  )
}
