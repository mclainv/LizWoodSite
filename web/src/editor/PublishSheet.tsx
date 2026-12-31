// What will go live and sending it, how that is going, and going back to what
// visitors see now.
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { discardChanges, publishDraft } from '../server/draft.ts'
import { categories } from './boards.ts'
import { Icon } from './Icon.tsx'
import type { Keeper, Kept } from './keeper.ts'
import { listed, sentences, type Line } from './sentences.ts'
import { Sheet } from './Sheet.tsx'
import { whatChanged } from './what-changed.ts'
import styles from './editor.module.css'

export function PublishSheet({ keeper, kept: { data, saving }, uploading, wentLive, onGo, onClose }: {
  keeper: Keeper
  kept: Kept
  /** Whether files are still on their way up. */
  uploading: boolean
  /** Whether what is live went out while she was here. */
  wentLive: boolean
  /** Hears of the line that was followed. */
  onGo: (line: Line) => void
  onClose: () => void
}) {
  const { draft, live, version, progress: { state, onItsWay } } = data
  const { changes, staying, look, problems } = useMemo(
    () => sentences(whatChanged(draft, live?.site ?? null, categories), categories),
    [draft, live],
  )
  const [asking, setAsking] = useState(false)
  const sendIt = useServerFn(publishDraft)
  const goBack = useServerFn(discardChanges)
  const publish = useAction(() => sendIt({ data: { version } }), () => keeper.reread())
  const discard = useAction(
    () => goBack({ data: { version } }),
    async (done) => {
      // What there was to undo is gone with the changes.
      await keeper.reread({ forget: done })
      if (done) setAsking(false)
    },
  )
  // Someone else may have published or changed something since the Draft was read.
  useEffect(() => void keeper.reread(), [keeper])

  if (state === 'publishing') {
    return (
      <Sheet title="Going live" side onClose={onClose}>
        <div className={styles.going} />
        <p>Your site is being rebuilt. It takes a minute or two, and visitors see the old one until it’s ready.</p>
        <p className={styles.hint}>You can close this and keep working. New changes wait for the next Publish.</p>
      </Sheet>
    )
  }

  // Saved by a publish, but not on the site.
  const unsent = state === 'failed' || state === 'waiting'
  const some = changes.length > 0
  const one = changes.length === 1

  if (asking) {
    return (
      <Sheet title="Discard changes?" side onClose={onClose}>
        <p>This puts everything back to what visitors see now. {some ? 'You will lose:' : 'What you published last won’t go live.'}</p>
        <Lines lines={changes} onGo={onGo} />
        {staying.length > 0 && (
          <p>
            {listed(staying.map(({ title }) => title))} {staying.length === 1 ? 'isn’t finished, so it stays' : 'aren’t finished, so they stay'} in your Draft.
          </p>
        )}
        <form onSubmit={discard.go}>
          <button type="submit" className={`${styles.button} ${styles.main}`} disabled={discard.busy || saving !== 'saved'}>
            {discard.busy ? 'Discarding…' : some && !one ? 'Discard them' : 'Discard it'}
          </button>
          <button type="button" className={styles.button} disabled={discard.busy} onClick={() => setAsking(false)}>
            Keep my changes
          </button>
          <Wrong words={discard.wrong} />
        </form>
        <p className={styles.hint}>Undo can’t bring them back. If you discard something by mistake, ask your developer.</p>
      </Sheet>
    )
  }

  const title =
    state === 'failed' ? 'It didn’t go live'
    : state === 'waiting' ? 'Saved, but not live yet'
    : some ? 'What will go live'
    : wentLive ? 'It’s live'
    : 'Nothing to publish'
  const send = state === 'failed' ? 'Try again' : state === 'waiting' ? 'Publish again' : one ? 'Publish this change' : 'Publish these changes'
  return (
    <Sheet title={title} side onClose={onClose}>
      {state === 'failed' && (
        <p>Something went wrong while rebuilding the site. Nothing is lost: visitors still see the old one, and your Draft is safe.</p>
      )}
      {state === 'waiting' && <p>What you published goes live the next time the site is rebuilt.</p>}
      {!some && !unsent && <p>{wentLive ? 'Visitors see your changes now.' : 'Visitors already see everything in your Draft.'}</p>}
      <Lines lines={changes} onGo={onGo} />
      <Lines title="Staying in your Draft" lines={staying} onGo={onGo} />
      {some && <Lines title="Worth a look first" lines={look} onGo={onGo} />}
      {problems.length > 0 && (
        <section aria-label="Ask your developer">
          <h3>Ask your developer</h3>
          <p>Publishing has to wait until they have fixed this:</p>
          <ul>
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </section>
      )}
      {(some || unsent) && (
        <form onSubmit={publish.go}>
          {saving === 'failing' && <p>Your last changes aren’t saved yet, and publishing has to wait for them.</p>}
          {uploading && <p>Files are still being added. What isn’t there yet won’t go live with this.</p>}
          <button type="submit" className={`${styles.button} ${styles.main}`} disabled={publish.busy || saving !== 'saved' || problems.length > 0}>
            <Icon name="send" />
            {publish.busy ? 'Publishing…' : send}
          </button>
          <Wrong words={publish.wrong} />
          {live && !onItsWay && (
            <button type="button" className={`${styles.button} ${styles.quiet}`} disabled={publish.busy} onClick={() => setAsking(true)}>
              Discard changes instead…
            </button>
          )}
          {state === 'failed' && <p className={styles.hint}>If it keeps happening, ask your developer.</p>}
        </form>
      )}
    </Sheet>
  )
}

function Lines({ title, lines, onGo }: { title?: string; lines: Line[]; onGo: (line: Line) => void }) {
  if (lines.length === 0) return null
  return (
    <section aria-label={title}>
      {title && <h3>{title}</h3>}
      <ul className={styles.lines}>
        {lines.map((line) => (
          <li key={`${line.title} ${line.text}`}>
            <Link to="/edit" search={line.to} onClick={() => onGo(line)}>
              <b>{line.title}</b>
              <span>{line.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const Wrong = ({ words }: { words: string | undefined }) => words && <p className={styles.refused} role="alert">{words}</p>

/**
 * Something the server does while Liz waits: busy until the page shows the
 * result, which `show` sees to. `done` is false when it was not done.
 */
function useAction(act: () => Promise<object>, show: (done: boolean) => Promise<void>) {
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState<string>()

  async function go(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setWrong(undefined)
    try {
      const answer = await act()
      const refused = 'refused' in answer ? String(answer.refused) : undefined
      // After a refusal too: the Draft may not be what the page shows.
      await show(refused === undefined)
      setWrong(refused)
    } catch {
      // It may have been done all the same. Reading that can take until the connection is back.
      void show(false)
      setWrong('No answer from the site. Try again in a moment.')
    }
    setBusy(false)
  }
  return { busy, wrong, go }
}
