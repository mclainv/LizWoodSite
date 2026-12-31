// The Draft as visitors would see it: the site's own pages in a frame the size
// of their screen, made smaller where there isn't the room.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PREVIEW } from '../preview/address.ts'
import { Icon } from './Icon.tsx'
import { lacking, type Draft } from './what-changed.ts'
import styles from './editor.module.css'

const SCREENS = [
  { name: 'Laptop', width: 1440, height: 860 },
  { name: 'Phone', width: 390, height: 780 },
  { name: 'Tablet', width: 820, height: 1100 },
  { name: 'Phone, sideways', width: 844, height: 390 },
] as const
type Screen = (typeof SCREENS)[number]

/** Opens at `page`, an address of the public site. */
export function Preview({ draft, page, first, onClose }: {
  draft: Draft
  page: string
  first: Screen['name']
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const desk = useRef<HTMLDivElement>(null)
  const [screen, setScreen] = useState<Screen>(() => SCREENS.find(({ name }) => name === first)!)
  const [room, setRoom] = useState<{ width: number; height: number }>()
  // From here on the frame goes where its links lead.
  const [start] = useState(page === '/' ? PREVIEW : PREVIEW + page)

  // Before the frame's own script runs, which looks for it.
  useLayoutEffect(() => {
    window.draftToPreview = draft
    return () => {
      delete window.draftToPreview
    }
  }, [draft])
  useEffect(() => {
    dialog.current!.showModal()
    const sizes = new ResizeObserver(([entry]) => setRoom(entry!.contentRect))
    sizes.observe(desk.current!)
    return () => sizes.disconnect()
  }, [])

  const { width, height } = screen
  const scale = room ? Math.min(1, room.width / width, room.height / height) : 0
  const unfinished = draft.project.some((project) => lacking(project, draft.gallery_entry).length > 0)
  return (
    <dialog ref={dialog} className={styles.preview} aria-label="Preview" onClose={onClose}>
      <header>
        <fieldset aria-label="Screen">
          {SCREENS.map((one) => (
            <button key={one.name} type="button" aria-pressed={one === screen} onClick={() => setScreen(one)}>
              {one.name}
            </button>
          ))}
        </fieldset>
        <button type="button" className={styles.button} aria-label="Close preview" onClick={() => dialog.current!.close()}>
          <Icon name="close" />
          <span>Close preview</span>
        </button>
      </header>
      <div ref={desk} className={styles.desk}>
        <div className={styles.frame} style={{ width: width * scale, height: height * scale }}>
          <iframe title="Your site" src={start} style={{ width, height, scale }} />
        </div>
      </div>
      <p className={styles.hint}>
        Your Draft, as visitors would see it.{unfinished && ' Unfinished Projects show here, but not to visitors.'}
      </p>
    </dialog>
  )
}
