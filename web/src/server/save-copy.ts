import { changeDraft, HAS_CHANGED, reasonOf, type Refused } from './change-draft.ts'
import { copyJson } from './draft-tables.ts'
import type { RunBatch } from './database.ts'

// Written out in SQL so the database does the copying: a Worker has 10 ms of
// processing for each request.

// Unfinished Projects stay behind, and so does whatever opens them.
const PROJECT = 'finished_project'
const PIECE = `(SELECT * FROM piece WHERE link_project_id IS NULL OR link_project_id IN (SELECT id FROM ${PROJECT}))`

// Only the files this copy shows: a file is deleted once no copy names it.
const COPY = copyJson({
  project: PROJECT,
  gallery_entry: `(SELECT * FROM gallery_entry WHERE project_id IN (SELECT id FROM ${PROJECT}))`,
  forward: `(SELECT * FROM forward WHERE project_id IN (SELECT id FROM ${PROJECT}))`,
  piece: PIECE,
  placement: `(SELECT * FROM placement WHERE piece_id IN (SELECT id FROM ${PIECE}))`,
})

// What the tables can't insist on, and would stop every build after this one.
// ?1 holds the addresses of the Categories, which are in the code.
const CATEGORIES = '(SELECT value FROM json_each(?1))'
const VIDEO = `(SELECT id FROM media WHERE kind = 'video')`
const PROBLEMS = `SELECT * FROM (
  SELECT id || ' (' || board || ')' AS who, CASE
    WHEN (SELECT count(*) FROM placement WHERE piece_id = p.id) < CASE kind WHEN 'decoration' THEN 1 ELSE 2 END
      THEN 'is missing from an Arrangement'
    WHEN kind = 'decoration' AND (SELECT count(*) FROM placement WHERE piece_id = p.id) > 1
      THEN 'is a Decoration in both Arrangements'
    WHEN board NOT IN ('home', 'about') AND board NOT IN ${CATEGORIES} THEN 'is on a Board that does not exist'
    WHEN link_board NOT IN ('home', 'about') AND link_board NOT IN ${CATEGORIES} THEN 'opens a Board that does not exist'
    WHEN media_id IN ${VIDEO} OR pin_media_id IN ${VIDEO}
      OR EXISTS (SELECT 1 FROM placement WHERE piece_id = p.id AND media_id IN ${VIDEO}) THEN 'shows a video, which only a Gallery can'
  END AS problem FROM ${PIECE} p
  UNION ALL
  SELECT name, CASE
    WHEN category NOT IN ${CATEGORIES} THEN 'is in a Category that does not exist'
    WHEN title_media_id IN ${VIDEO} OR description_media_id IN ${VIDEO} THEN 'has a video as its title or Description'
  END FROM ${PROJECT}
) WHERE problem IS NOT NULL`

/** ?1 is the version of the Draft that was read, or NULL to take it as it is. */
const CHANGED = `SELECT CASE WHEN ?1 <> (SELECT version FROM draft) THEN '${HAS_CHANGED}' END`

/**
 * Saves the Draft as the next published copy and answers with its number. The
 * live site shows it once the site is rebuilt. Unfinished Projects are left
 * out, with what opens them. From here, whatever the copy no longer holds has
 * its 30 days in Recently removed.
 *
 * Refuses, and changes nothing, if the site could not be built from the copy,
 * naming each piece or Project at fault. Also refuses if the Draft is no longer
 * at `version`. `startedAt` is when its build is being asked for.
 */
export async function saveCopy(
  run: RunBatch,
  by: string,
  categories: { slug: string }[],
  { version = null, startedAt = null }: { version?: number | null; startedAt?: string | null } = {},
): Promise<{ number: number } | Refused> {
  const slugs = JSON.stringify(categories.map(({ slug }) => slug))
  try {
    const { rows } = await changeDraft(run, [
      {
        // With a problem there is no site to save, and the column's NOT NULL undoes the whole batch.
        sql: `INSERT INTO published (published_by, started_at, site)
          SELECT ?2, ?3, CASE WHEN ?4 <> (SELECT version FROM draft) OR EXISTS (${PROBLEMS}) THEN NULL ELSE ${COPY} END
          RETURNING number`,
        params: [slugs, by, startedAt, version],
      },
      { sql: `UPDATE removal SET off_site_at = datetime('now') WHERE off_site_at IS NULL` },
    ])
    return { number: Number(rows[0]?.[0]?.number) }
  } catch (reason) {
    const changed = await reasonOf(run, CHANGED, [version])
    if (changed) return { refused: changed }
    const [problems = []] = await run([{ sql: PROBLEMS, params: [slugs] }])
    if (problems.length === 0) throw reason
    const list = problems.map(({ who, problem }) => `${String(who)} ${String(problem)}`).join('; ')
    return { refused: `Only your developer can fix this first: ${list}.` }
  }
}

const NEWEST = `withdrawn_at IS NULL ORDER BY number DESC LIMIT 1`

/** The number of the copy the next build will show. */
export const NEWEST_NUMBER = `(SELECT number FROM published WHERE ${NEWEST})`

/**
 * The rows of `table` on the site or about to be: in the copy that is live, whose
 * number is parameter `live`, or in the newest. For `FROM`: `shown.value` is one row.
 */
export const onSite = (table: 'project' | 'forward', live: number) => `published, json_each(published.site, '$.${table}') AS shown
  WHERE (published.number = ?${live} OR published.number = ${NEWEST_NUMBER})`

/** The copy every build shows. */
export const NEWEST_COPY = `SELECT number, site FROM published WHERE ${NEWEST}`
