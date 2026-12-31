// The Editor's page: one bar, the menu at the left, and in the middle a Board,
// the Projects or one of them, or what was recently removed. Publishing is a
// small window over any of them.
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import '@fontsource-variable/instrument-sans/wght.css'
import { loadEditor, makeProject, moveToCategory, removeFromDraft, restoreRemoved, saveToDraft } from '../server/draft.ts'
import type { EditorData } from '../server/editor-data.ts'
import { boards } from './boards.ts'
import { Desk, isTyping } from './Desk.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { keepDraft, type Kept, type Server } from './keeper.ts'
import { OneProject } from './OneProject.tsx'
import { press, shown, startingPanes, type Panes } from './panes.ts'
import { lookAt } from './picture.ts'
import { pageOf, placeOf, type FirstPick, type Place } from './places.ts'
import { Preview } from './Preview.tsx'
import { ProjectsPage } from './Projects.tsx'
import { PublishSheet } from './PublishSheet.tsx'
import { RemovedPage } from './RemovedPage.tsx'
import { send } from './send.ts'
import type { Line } from './sentences.ts'
import { useGoing } from './Upload.tsx'
import { keepUploads } from './uploads.ts'
import { useProgress } from './useProgress.ts'
import { useIsSmall, useWindowWidth } from './useWindow.ts'
import styles from './editor.module.css'

export async function load(): Promise<EditorData> {
  const response = await loadEditor()
  return (await response.json()) as EditorData
}

const server: Server = {
  load,
  save: (edits) => saveToDraft({ data: edits }),
  remove: (what) => removeFromDraft({ data: what }),
  restore: (removal) => restoreRemoved({ data: { removal } }),
  make: (project) => makeProject({ data: project }),
  move: (to) => moveToCategory({ data: to }),
}

const PANES = 'editor-panes'

export function Editor({ data, place }: { data: EditorData; place: Place }) {
  const [keeper] = useState(() => keepDraft(data, server))
  const kept = useSyncExternalStore(keeper.subscribe, keeper.getSnapshot)
  const board = boards.find(({ slug }) => slug === place.board) ?? boards[0]!
  const small = useIsSmall()
  const width = useWindowWidth()
  const [chosen, setPanes] = useState(() => startingPanes(rememberedPanes(), window.innerWidth))
  const panes = shown(chosen, width)
  const sheet = useRef<HTMLDialogElement>(null)
  const [adding, setAdding] = useState(false)
  const [uploads] = useState(() => keepUploads({ lookAt, send }))
  const going = useGoing(uploads)
  const [first, setFirst] = useState<FirstPick>()
  const [publishing, setPublishing] = useState(false)
  const wentLive = useProgress(keeper, kept.data.progress)
  const navigate = useNavigate()

  function toggle(which: keyof Panes) {
    const next = press(chosen, which, width)
    setPanes(next)
    try {
      localStorage.setItem(PANES, JSON.stringify(next))
    } catch {
      // Not remembered, then.
    }
  }

  /** From the window about publishing, to where a line of it can be seen. */
  function follow({ pick }: Line) {
    setPublishing(false)
    setFirst(pick)
    if (pick?.in === 'phone' && !small && !panes.phone) toggle('phone')
  }

  /** Undoes or redoes, and goes to where that can be seen. */
  function step(which: 'undo' | 'redo') {
    const before = keeper.getSnapshot().data.draft
    const about = keeper[which]()
    const its = about && placeOf(about, keeper.getSnapshot().data.draft, before)
    if (its && (its.project !== place.project || (its.board && (its.board !== board.slug || place.page)))) void navigate({ to: '/edit', search: its })
  }
  const undo = () => step('undo')
  const redo = () => step('redo')

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    // In the preview it couldn't be seen.
    if (!(event.ctrlKey || event.metaKey) || isTyping(event) || place.preview) return
    const key = event.key.toLowerCase()
    if (key !== 'z' && key !== 'y') return
    event.preventDefault()
    if (key === 'y' || event.shiftKey) redo()
    else undo()
  })
  useEffect(() => {
    const tryNow = () => keeper.tryNow()
    // Coming back from another tab may be coming back from signing in there.
    const onReturn = () => document.visibilityState === 'visible' && tryNow()
    window.addEventListener('keydown', onKey)
    window.addEventListener('online', tryNow)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('online', tryNow)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [keeper])

  const isUploading = (elsewhere: boolean) =>
    [...going].some(([where, { at }]) => at > 0 && !(elsewhere && place.project && where.startsWith(`${place.project} `)))
  const unsaved = kept.saving !== 'saved' || isUploading(false)
  useEffect(() => {
    if (!unsaved) return
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [unsaved])

  const onBoard = !place.page && !place.project
  const { draft } = kept.data
  const here = new Set(draft.piece.filter((piece) => piece.board === board.slug).map(({ id }) => id))
  const waits = draft.placement.some((spot) => spot.arrangement === 'phone' && spot.waiting === 1 && here.has(spot.piece_id))

  const openSheet = () => sheet.current!.showModal()
  const where = (
    <button type="button" className={styles.where} aria-label="Boards" onClick={openSheet}>
      {onBoard ? <Lettering board={board} /> : <b>{TITLES[place.page ?? 'projects']}</b>}
      <Icon name="down" />
    </button>
  )
  const history = (
    <span className={styles.history}>
      <IconButton icon="undo" label="Undo" title={kept.undo ? `Undo: ${kept.undo}` : 'Undo'} disabled={!kept.undo} onClick={undo} />
      <IconButton icon="redo" label="Redo" title={kept.redo ? `Redo: ${kept.redo}` : 'Redo'} disabled={!kept.redo} onClick={redo} />
    </span>
  )
  const desk = { keeper, kept, board: board.slug, title: board.title, adding, onAdded: () => setAdding(false) }
  const brought = { first: first?.board === board.slug ? first : undefined, onFirst: () => setFirst(undefined) }
  const project = draft.project.find(({ id }) => id === place.project)
  const page = !onBoard && (
    // Each starts at its top.
    <main key={place.project ?? place.page} className={`${styles.page} ${place.page === 'removed' ? '' : styles.wide}`}>
      {place.page === 'removed' ? (
        <RemovedPage keeper={keeper} kept={kept} />
      ) : project ? (
        <OneProject
          keeper={keeper}
          kept={kept}
          project={project}
          uploads={uploads}
          view={small ? 'phone' : 'desktop'}
          onPinned={(id) => setFirst({ board: project.category, id, in: small ? 'phone' : 'desktop' })}
        />
      ) : (
        <ProjectsPage keeper={keeper} kept={kept} />
      )}
    </main>
  )
  const list = (
    // The press it listens for has its keyboard twins: Enter on a link is a click, and Escape closes.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={sheet}
      className={styles.sheet}
      aria-label="Boards"
      // The sheet fills the dialog, so a press on the dialog itself missed it.
      onClick={(event) => {
        if (event.target === event.currentTarget || (event.target as Element).closest('a')) event.currentTarget.close()
      }}
    >
      <Places place={place} board={board.slug} />
    </dialog>
  )
  const { state } = kept.data.progress
  const publish = state === 'publishing' ? 'Going live…' : state === 'failed' ? 'Didn’t go live' : 'Publish'
  // The button and the window belong to an address of their own, so that Back closes the preview.
  const { preview: previewing, ...under } = place
  const roomy = width >= 1000
  const previewButton = (
    <Link to="/edit" search={{ ...under, preview: true }} className={`${styles.button} ${roomy ? '' : styles.bare}`} aria-label="Preview" title="Preview">
      <Icon name="eye" />
      {roomy && 'Preview'}
    </Link>
  )
  const preview = previewing && (
    <Preview
      draft={draft}
      page={pageOf(under, draft)}
      first={small ? 'Phone' : 'Laptop'}
      onClose={() => void navigate({ to: '/edit', search: under })}
    />
  )
  const publishSheet = publishing && (
    <PublishSheet
      keeper={keeper}
      kept={kept}
      uploading={isUploading(false)}
      wentLive={wentLive}
      onGo={follow}
      onClose={() => setPublishing(false)}
    />
  )

  const aProject = !onBoard && place.page !== 'removed'
  if (small) {
    const dock = (
      <div className={styles.tools}>
        <button type="button" className={styles.tool} onClick={openSheet}>
          <Icon name="boards" />
          <span>Boards</span>
        </button>
        {onBoard && (
          <button type="button" className={styles.tool} onClick={() => setAdding(true)}>
            <Icon name="plus" />
            <span>Add</span>
          </button>
        )}
        <Link to="/edit" search={{ page: 'projects' }} className={styles.tool} aria-current={aProject ? 'page' : undefined}>
          <Icon name="picture" />
          <span>Projects</span>
        </Link>
        <button type="button" className={styles.tool} onClick={() => setPublishing(true)}>
          <Icon name="send" />
          <span>{publish}</span>
        </button>
      </div>
    )
    return (
      <div className={`${styles.editor} ${styles.small}`}>
        <header className={styles.bar}>
          {where}
          <span className={styles.space} />
          <Status kept={kept} uploading={isUploading(true)} short />
          {history}
          {previewButton}
        </header>
        {page ? (
          <>
            {page}
            <footer className={styles.dock}>{dock}</footer>
          </>
        ) : (
          <Desk key={board.slug} {...desk} {...brought} phone small>
            {dock}
          </Desk>
        )}
        {list}
        {publishSheet}
        {preview}
      </div>
    )
  }

  // The two panes' buttons are at the two ends of the bar and never move, so a
  // second press on the same spot puts things back.
  return (
    <div className={styles.editor}>
      <header className={styles.bar}>
        <IconButton icon="menu" label="Menu" title={panes.menu ? 'Hide the menu' : 'Show the menu'} pressed={panes.menu} onClick={() => toggle('menu')} />
        {where}
        {onBoard && (
          <button type="button" className={styles.button} onClick={() => setAdding(true)}>
            <Icon name="plus" />
            Add
          </button>
        )}
        <span className={styles.space} />
        {history}
        <Status kept={kept} uploading={isUploading(true)} short={!roomy} />
        {previewButton}
        <button type="button" className={`${styles.button} ${styles.main}`} onClick={() => setPublishing(true)}>
          <Icon name="send" />
          {publish}
        </button>
        <button
          type="button"
          className={`${styles.button} ${styles.pane}`}
          aria-pressed={onBoard && panes.phone}
          disabled={!onBoard}
          title={waits && !panes.phone ? 'Something there isn’t placed yet' : undefined}
          onClick={() => toggle('phone')}
        >
          <Icon name="phone" />
          Phone
          {onBoard && waits && !panes.phone && <em className={styles.dot} />}
        </button>
      </header>
      <div className={styles.panes}>
        {panes.menu && (
          <div className={styles.menu}>
            <Places place={place} board={board.slug} />
          </div>
        )}
        {page || (
          <Desk key={board.slug} {...desk} {...brought} phone={panes.phone} small={false}>
            {null}
          </Desk>
        )}
      </div>
      {list}
      {publishSheet}
      {preview}
    </div>
  )
}

/** What the browser kept of the panes, if it may keep anything. */
function rememberedPanes(): string | null {
  try {
    return localStorage.getItem(PANES)
  } catch {
    return null
  }
}

const TITLES = { projects: 'Projects', removed: 'Recently removed' }

function Places({ place, board }: { place: Place; board: string }) {
  const current = (on: boolean) => ({ 'data-on': on || undefined, 'aria-current': on ? ('page' as const) : undefined })
  return (
    <nav className={styles.places} aria-label="Boards">
      {boards.map((one) => (
        <Link key={one.slug} to="/edit" search={{ board: one.slug }} {...current(!place.page && !place.project && one.slug === board)}>
          <Lettering board={one} />
        </Link>
      ))}
      <hr />
      <Link to="/edit" search={{ page: 'projects' }} {...current(place.page === 'projects' || place.project !== undefined)}>
        Projects and Galleries
      </Link>
      <Link to="/edit" search={{ page: 'removed' }} {...current(place.page === 'removed')}>
        Recently removed
      </Link>
    </nav>
  )
}

function Lettering({ board: { slug, title, picture } }: { board: (typeof boards)[number] }) {
  const { src, width, height } = picture
  return <img className={styles.lettering} data-board-name={slug} src={src} alt={title} width={width} height={height} draggable={false} />
}

function IconButton({ icon, label, title, pressed, disabled, onClick }: {
  icon: IconName
  label: string
  title: string
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={`${styles.button} ${styles.bare} ${pressed === undefined ? '' : styles.pane}`}
      aria-label={label}
      aria-pressed={pressed}
      title={title}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} />
    </button>
  )
}

/** Tries before it may be more than a bad connection. */
const MANY = 3

/**
 * Always there, beside the buttons, and only as loud as it has to be. `uploading`:
 * files are on their way that the page doesn't show.
 */
function Status({ kept: { saving, tries, trouble }, uploading, short = false }: { kept: Kept; uploading: boolean; short?: boolean }) {
  const slow = useLasting(saving === 'saving', 500)
  let words: ReactNode = short ? 'Saved' : 'Saved to your Draft'
  if (uploading) words = 'Adding files…'
  if (slow) words = 'Saving…'
  if (saving === 'failing') words = short ? 'Not saved yet' : 'Not saved yet. Trying again…'
  else if (tries > 0) words = short ? 'No answer' : 'No answer from the site. Trying again…'
  return (
    <span className={styles.status} data-short={short || undefined} data-bad={tries > 0 || undefined}>
      <output aria-label="Saving">{words}</output>
      {(trouble || tries >= MANY) && (
        <span className={styles.trouble} role="alert">
          {trouble ?? (
            <>
              Keep this page open: what you changed is only here. You may have been signed out.{' '}
              <a href="/edit" target="_blank">Sign in again in a new tab</a>, then come back.
            </>
          )}
        </span>
      )}
    </span>
  )
}

/** Whether something has been so for a while. */
function useLasting(is: boolean, ms: number): boolean {
  const [lasting, setLasting] = useState(false)
  useEffect(() => {
    if (!is) return
    const timer = setTimeout(() => setLasting(true), ms)
    return () => {
      clearTimeout(timer)
      setLasting(false)
    }
  }, [is, ms])
  return is && lasting
}
