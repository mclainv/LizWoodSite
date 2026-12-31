import type { Refused } from './change-draft.ts'
import { stamp, type RunBatch } from './database.ts'
import { NEWEST_NUMBER, saveCopy } from './save-copy.ts'

// Sending a published copy out, and knowing how that went.

/** A build not heard from for this long is taken to have failed. */
const PATIENCE_MS = 25 * 60 * 1000

export type Progress = {
  /** `waiting`: saved, but no build was asked for, so it goes out with the next one. */
  state: 'live' | 'publishing' | 'failed' | 'waiting'
  /** The newest copy that isn't withdrawn; null before the first. */
  number: number | null
  /** The copy the site shows. */
  live: number | null
  /**
   * Whether a build asked for may still put a newer copy on the site: the
   * newest's, or an earlier one's. Nothing can be discarded meanwhile.
   */
  onItsWay: boolean
}

/** Asks for a build of the site, and answers whether the request was taken. */
export type AskForBuild = () => Promise<boolean>

/** From a deploy hook's address, which only some deployments have. */
export function buildHook(address: string | undefined): AskForBuild | undefined {
  if (!address) return undefined
  return () =>
    fetch(address, { method: 'POST', signal: AbortSignal.timeout(10_000) }).then(
      (response) => response.ok,
      () => false,
    )
}

/** The number of the copy this deployment was built from (build/site-content.ts), or null if it doesn't say. */
export async function liveNumber(assets: Fetcher): Promise<number | null> {
  const response = await assets.fetch('https://assets.local/published.json')
  if (!response.ok) return null
  return ((await response.json()) as { number: number }).number
}

/** A copy asked for at or before this has been waited for long enough. */
export const patienceEnds = (now: Date) => stamp(new Date(now.getTime() - PATIENCE_MS))

// In the SQL below, `live` and `cutoff` are the numbers of the parameters.

/** True while some copy newer than the live one has a build that may still land. */
export const onItsWay = (live: number, cutoff: number) => `EXISTS (SELECT 1 FROM published
  WHERE number > coalesce(?${live}, 0) AND withdrawn_at IS NULL AND failed_at IS NULL AND started_at > ?${cutoff})`

/** A SELECT of the newest copy's number and state, and of whether any copy is on its way. */
export const newestCopyState = (live: number, cutoff: number) => `SELECT number, CASE
    WHEN number <= ?${live} THEN 'live'
    WHEN failed_at IS NOT NULL OR started_at <= ?${cutoff} THEN 'failed'
    WHEN started_at IS NULL THEN 'waiting'
    ELSE 'publishing'
  END AS state, ${onItsWay(live, cutoff)} AS on_its_way
  FROM published WHERE number = ${NEWEST_NUMBER}`

export function progressFrom(row: Record<string, unknown> | undefined, live: number | null): Progress {
  if (!row) return { state: 'live', number: null, live, onItsWay: false }
  return { state: row.state as Progress['state'], number: Number(row.number), live, onItsWay: row.on_its_way === 1 }
}

export async function progressOf(run: RunBatch, live: number | null, now: Date): Promise<Progress> {
  const [[row] = []] = await run([{ sql: newestCopyState(1, 2), params: [live, patienceEnds(now)] }])
  return progressFrom(row, live)
}

const markFailed = (run: RunBatch, number: number, now: Date) =>
  run([{ sql: 'UPDATE published SET failed_at = ?1 WHERE number = ?2', params: [stamp(now), number] }])

/**
 * Saves the Draft as a copy and asks for the site to be built from it. Refuses
 * as `saveCopy` does, and if the Draft is no longer at `version`. Without a way
 * to ask for a build, the copy is saved and waits for one.
 */
export async function publish(
  run: RunBatch,
  { by, version, categories, askForBuild, now }: {
    by: string
    version: number
    categories: { slug: string }[]
    askForBuild: AskForBuild | undefined
    now: Date
  },
): Promise<{ number: number; build: 'started' | 'no-hook' | 'failed' } | Refused> {
  const saved = await saveCopy(run, by, categories, { version, startedAt: askForBuild ? stamp(now) : null })
  if ('refused' in saved) return saved
  const { number } = saved
  if (!askForBuild) return { number, build: 'no-hook' }
  if (await askForBuild()) return { number, build: 'started' }
  await markFailed(run, number, now)
  return { number, build: 'failed' }
}

/** Asks again for the newest copy to be built, if it isn't live or on its way. */
export async function tryAgain(
  run: RunBatch,
  { askForBuild, live, now }: { askForBuild: AskForBuild | undefined; live: number | null; now: Date },
): Promise<{ build: 'started' | 'no-hook' | 'failed' | 'not-needed' }> {
  if (!askForBuild) return { build: 'no-hook' }
  // Claimed in one statement, so two people pressing it ask once.
  const [[claimed] = []] = await run([
    {
      sql: `UPDATE published SET started_at = ?1, failed_at = NULL
        WHERE number = ${NEWEST_NUMBER} AND number > coalesce(?2, 0)
          AND (failed_at IS NOT NULL OR started_at IS NULL OR started_at <= ?3)
        RETURNING number`,
      params: [stamp(now), live, patienceEnds(now)],
    },
  ])
  if (!claimed) return { build: 'not-needed' }
  if (await askForBuild()) return { build: 'started' }
  await markFailed(run, Number(claimed.number), now)
  return { build: 'failed' }
}

/**
 * Records that a build failed, and answers whether anyone should be told: only
 * when a copy was waiting to go live. Nothing calls it yet. It is for the
 * `queue` handler in src/server.ts that will take Cloudflare's build events and
 * send the developer an email.
 */
export async function buildFailed(run: RunBatch, live: number | null, now: Date): Promise<boolean> {
  const [marked = []] = await run([
    {
      sql: `UPDATE published SET failed_at = ?1
        WHERE number = ${NEWEST_NUMBER} AND number > ?2 AND failed_at IS NULL RETURNING number`,
      params: [stamp(now), live],
    },
  ])
  return marked.length > 0
}
