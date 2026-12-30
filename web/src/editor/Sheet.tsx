// A small window over the page: pinned near the top, so that a line that comes
// or goes in it moves nothing above.
import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './Icon.tsx'
import styles from './editor.module.css'

/** Open for as long as it is on the page. What has `data-first` has the cursor. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const sheet = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    sheet.current!.showModal()
    // Not the cross, which comes first.
    sheet.current!.querySelector<HTMLElement>('[data-first]')?.focus()
  }, [])
  return (
    // The press it listens for has a keyboard twin: Escape closes it.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={sheet}
      className={styles.add}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
    >
      <div>
        <header>
          <h2>{title}</h2>
          <button type="button" className={`${styles.button} ${styles.bare}`} aria-label="Close" onClick={() => sheet.current!.close()}>
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
