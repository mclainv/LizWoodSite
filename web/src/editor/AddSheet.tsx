// What can be put on a Board: a picture of Liz's own, or a star or an arrow.
import { useEffect, useRef, useState } from 'react'
import type { Piece } from '../content/board.ts'
import { sized } from '../content/media-path.ts'
import type { ReadyFile } from '../server/editor-data.ts'
import type { Uploaded } from '../server/upload.ts'
import { PICTURES } from './accepted.ts'
import { Icon } from './Icon.tsx'
import { lookAt, send, type Chosen } from './picture.ts'
import styles from './editor.module.css'

const KINDS = [
  { kind: 'item', words: 'Pinned, visitors can move it' },
  { kind: 'label', words: 'Lettering, stays put' },
] as const

type Sending = { share: number } | { trouble: string; again?: Chosen }

export function AddSheet({ title, ready, small, onAdd, onClose }: {
  /** Of the Board. */
  title: string
  ready: ReadyFile[]
  small: boolean
  onAdd: (kind: Piece['kind'], file: Uploaded['file'] | ReadyFile) => void
  onClose: () => void
}) {
  const sheet = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState<Piece['kind']>('item')
  const [sending, setSending] = useState<Sending>()
  const busy = sending !== undefined && 'share' in sending
  // Closed meanwhile, it adds nothing.
  const open = useRef(true)
  useEffect(() => {
    open.current = true
    sheet.current!.showModal()
    // Not the cross, which comes first.
    input.current!.focus()
    return () => {
      open.current = false
    }
  }, [])

  async function add(chosen: Chosen) {
    setSending({ share: 0 })
    try {
      const answer = await send(chosen, (share) => open.current && setSending({ share }))
      if (!open.current) return
      if ('refused' in answer) setSending({ trouble: answer.refused })
      else onAdd(kind, answer.file)
    } catch {
      if (open.current) setSending({ trouble: 'It didn’t arrive. You may be offline, or signed out.', again: chosen })
    }
  }
  async function choose(file: File | undefined) {
    if (!file) return
    const chosen = await lookAt(file)
    if ('refused' in chosen) setSending({ trouble: chosen.refused })
    else await add(chosen)
  }

  return (
    // The press it listens for has a keyboard twin: Escape closes it.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={sheet}
      className={styles.add}
      aria-label={`Add to ${title}`}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
    >
      <div>
        <header>
          <h2>Add to {title}</h2>
          <button type="button" className={`${styles.button} ${styles.bare}`} aria-label="Close" onClick={() => sheet.current!.close()}>
            <Icon name="close" />
          </button>
        </header>

        <h3>A picture from your {small ? 'phone' : 'computer'}</h3>
        <div className={styles.kinds}>
          {KINDS.map((one) => (
            <button key={one.kind} type="button" aria-pressed={kind === one.kind} disabled={busy} onClick={() => setKind(one.kind)}>
              {one.words}
            </button>
          ))}
        </div>
        <label className={`${styles.button} ${styles.main} ${styles.choose}`} data-busy={busy || undefined}>
          <input
            ref={input}
            type="file"
            // By name, so that an iPhone turns its own photos into JPEGs.
            accept={Object.keys(PICTURES).join(',')}
            disabled={busy}
            onChange={(event) => {
              void choose(event.target.files?.[0])
              event.target.value = ''
            }}
          />
          <span>{busy ? `Adding… ${Math.round(sending.share * 100)}%` : 'Choose a picture'}</span>
        </label>
        {sending && 'trouble' in sending && (
          <p className={styles.refused} role="alert">
            {sending.trouble}{' '}
            {sending.again && (
              <button type="button" className={styles.button} onClick={() => void add(sending.again!)}>
                Try again
              </button>
            )}
          </p>
        )}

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
      </div>
    </dialog>
  )
}
