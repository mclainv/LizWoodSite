// What publishing will change, and what was removed: plain pages for now.
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { categories } from '../content/site.ts'
import { buildAgain, discardChanges, loadProgress, publishDraft, restoreRemoved } from '../server/draft.ts'
import type { Progress } from '../server/publish.ts'
import type { Keeper, Kept } from './keeper.ts'
import { keptFor, sentences } from './sentences.ts'
import { whatChanged } from './what-changed.ts'
import styles from './editor.module.css'

type PageProps = { keeper: Keeper; kept: Kept }

const POLL_MS = 5000

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

export function PublishPage({ keeper, kept: { data, saving } }: PageProps) {
  const reload = useCallback(() => keeper.reread(), [keeper])
  const publish = useServerFn(publishDraft)
  const discard = useServerFn(discardChanges)
  const again = useServerFn(buildAgain)
  const [confirming, setConfirming] = useState(false)

  const found = useMemo(() => whatChanged(data.draft, data.live?.site ?? null, categories), [data])
  const { changes, warnings, problems } = sentences(found, categories)
  const { state, number, onItsWay } = useProgress(data.progress, reload)
  const { version, canBuild } = data
  // Someone else may have published or changed something since this page was opened.
  useEffect(() => void reload(), [reload])

  const unsent = number !== null && state !== 'live'
  const somethingToDiscard = data.live !== null && (changes.length > 0 || unsent)

  return (
    <>
      <h1>Publish</h1>
      <p>Signed in as {data.email}.</p>

      <h2>The site</h2>
      <p>
        <output>{progressLine(state, number, canBuild)}</output>
      </p>
      {/* Stays while its own answer is on the way. */}
      {canBuild && (state === 'failed' || state === 'waiting') && (
        <Action label="Try again" busy="Asking…" run={() => again()} reload={reload} />
      )}

      <h2>What publishing will change</h2>
      <List items={changes} none="Nothing: the Draft matches the live site." />
      {warnings.length > 0 && (
        <>
          <h3>Worth knowing</h3>
          <List items={warnings} />
        </>
      )}
      {problems.length > 0 && (
        <>
          <h3>Ask the developer</h3>
          <p>Publishing has to wait for these, which only the developer can fix.</p>
          <List items={problems} />
        </>
      )}
      <Action
        label="Publish"
        busy="Publishing…"
        disabled={saving !== 'saved' || problems.length > 0 || (changes.length === 0 && !unsent)}
        run={() => publish({ data: { version } })}
        reload={reload}
      />

      <h2>Discard changes</h2>
      {!somethingToDiscard ? (
        <p>There is nothing to discard.</p>
      ) : onItsWay ? (
        <p>Changes can be discarded once the publish has finished.</p>
      ) : !confirming ? (
        <button type="button" className={styles.button} onClick={() => setConfirming(true)}>
          Discard changes…
        </button>
      ) : (
        <>
          <p>The Draft goes back to the live site. Unfinished Projects stay. This will be lost:</p>
          <List items={changes} none="Nothing in the Draft." />
          {unsent && <p>The copy that did not go live is withdrawn.</p>}
          <Action
            label="Yes, discard"
            busy="Discarding…"
            disabled={saving !== 'saved'}
            run={() => discard({ data: { version } })}
            // What there was to undo is gone with the changes.
            reload={(done) => keeper.reread({ forget: done })}
            onDone={() => setConfirming(false)}
          >
            <button type="button" className={styles.button} onClick={() => setConfirming(false)}>
              Keep changes
            </button>
          </Action>
        </>
      )}
    </>
  )
}

export function RemovedPage({ keeper, kept: { data: { removed } } }: PageProps) {
  const restore = useServerFn(restoreRemoved)
  // What was removed since the last reading is not in the list yet.
  const [fresh, setFresh] = useState(false)
  useEffect(() => void keeper.reread().then(() => setFresh(true)), [keeper])

  return (
    <>
      <h1>Recently removed</h1>
      {!fresh ? null : removed.length === 0 ? (
        <p>Nothing.</p>
      ) : (
        <ul>
          {removed.map((removal) => (
            <li key={removal.id}>
              {removal.name} ({keptFor(removal.off_site_at, new Date())})
              <Action label="Restore" busy="Restoring…" run={() => restore({ data: { removal: removal.id } })} reload={() => keeper.reread()} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}


/** `progress` as it was read, watched while a publish is on its way: any change to it reloads the page. */
function useProgress(progress: Progress, reload: () => Promise<void>): Progress {
  const ask = useServerFn(loadProgress)
  useEffect(() => {
    if (progress.state !== 'publishing' && !progress.onItsWay) return
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    const poll = async () => {
      try {
        const now = await ask()
        if (stopped) return
        // What is live, and so what has changed, is read afresh.
        const same = now.state === progress.state && now.onItsWay === progress.onItsWay && now.live === progress.live
        if (!same) return await reload()
      } catch {
        // Offline, or the new site is just going out: the next try tells.
      }
      if (!stopped) timer = setTimeout(() => void poll(), POLL_MS)
    }
    timer = setTimeout(() => void poll(), POLL_MS)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [progress, ask, reload])
  return progress
}

function progressLine(state: Progress['state'], number: number | null, canBuild: boolean): string {
  if (number === null) return 'Nothing has been published yet.'
  if (state === 'live') return `Live: the site is up to date with copy ${number}.`
  if (state === 'publishing') return `Publishing copy ${number}. This takes a few minutes.`
  if (state === 'failed') return `Copy ${number} didn’t go live. The old site is still up, and your Draft is safe.`
  return canBuild
    ? `Copy ${number} is saved, and waits for a build.`
    : `Copy ${number} is saved. No build starts here: it goes out with the next build of the site.`
}

function List({ items, none }: { items: string[]; none?: string }) {
  if (items.length === 0) return <p>{none}</p>
  return (
    <ul>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

/**
 * A button that does one thing on the server. It stays busy until the page shows
 * the result, and says beside itself what went wrong.
 */
function Action({ label, busy, run, reload, onDone, disabled = false, children }: {
  label: string
  busy: string
  run: () => Promise<unknown>
  /** Shows the page as it is now. `done` is false after a refusal or an error. */
  reload: (done: boolean) => Promise<void>
  /** Called once the page shows that it worked. */
  onDone?: () => void
  disabled?: boolean
  children?: ReactNode
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(undefined)
    let refusal: string | undefined
    try {
      const answer = await run()
      if (typeof answer === 'object' && answer !== null && 'refused' in answer) refusal = String(answer.refused)
    } catch (e) {
      refusal = messageOf(e)
    }
    // After a refusal too: the Draft may not be what the page shows.
    await reload(refusal === undefined)
    setError(refusal)
    setPending(false)
    if (refusal === undefined) onDone?.()
  }

  return (
    <form className={styles.action} onSubmit={onSubmit}>
      <button type="submit" className={styles.button} disabled={pending || disabled}>
        {pending ? busy : label}
      </button>
      {children}
      {error && <span role="alert">{error}</span>}
    </form>
  )
}
