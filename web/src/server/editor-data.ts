import type { Ready } from '../../build/draft-rows.ts'
import type { CopyTables, PublishedCopy } from '../content/published-copy.ts'
import type { Draft } from '../editor/what-changed.ts'
import type { RunBatch } from './database.ts'
import { DRAFT_JSON } from './draft-tables.ts'
import { newestCopyState, patienceEnds, progressFrom, type Progress } from './publish.ts'
import { RECENTLY_REMOVED, type Removal } from './removal.ts'

export type ReadyFile = CopyTables['media'][number] & { ready: Ready }

export type EditorData = {
  email: string
  /** Of `draft`. Publishing or discarding names it. */
  version: number
  draft: Draft
  /** The copy the site shows. */
  live: { number: number; site: PublishedCopy } | null
  progress: Progress
  removed: Removal[]
  /** The ready-made files the Editor offers, used or not. */
  ready: ReadyFile[]
  /** Whether this deployment can ask for a build. */
  canBuild: boolean
}

/**
 * Everything the Editor's page shows, as the JSON of `EditorData`, all read at
 * one moment. The database makes nearly all of the JSON, and the Worker passes
 * it on unread: it has 10 ms of processing for each request.
 */
export async function editorData(
  run: RunBatch,
  { email, live, canBuild, now }: { email: string; live: number | null; canBuild: boolean; now: Date },
): Promise<string> {
  const [draft = [], copy = [], newest = [], removed = [], ready = []] = await run([
    { sql: `SELECT (SELECT version FROM draft) AS version, ${DRAFT_JSON} AS draft` },
    { sql: `SELECT json_object('number', number, 'site', json(site)) AS live FROM published WHERE number = ?1`, params: [live] },
    { sql: newestCopyState(1, 2), params: [live, patienceEnds(now)] },
    { sql: RECENTLY_REMOVED },
    { sql: 'SELECT id, file, kind, width, height, ready FROM media WHERE ready IS NOT NULL ORDER BY file' },
  ])
  const site = copy[0]?.live as string | undefined
  const rest: Omit<EditorData, 'version' | 'draft' | 'live' | 'removed'> = {
    email,
    progress: progressFrom(newest[0], live),
    ready: ready as ReadyFile[],
    canBuild,
  }
  const version = Number(draft[0]?.version)
  const known = `"version":${version},"draft":${String(draft[0]?.draft)},"live":${site ?? 'null'},"removed":${String(removed[0]?.removed)}`
  return `{${known},${JSON.stringify(rest).slice(1)}`
}
