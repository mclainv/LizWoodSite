import { COPY_SHAPE } from '../content/published-copy.ts'
import { freeAddress } from './address.ts'
import { changeDraft, reasonOf, refuseIf } from './change-draft.ts'
import { stamp, type RunBatch, type Statement } from './database.ts'
import { DRAFT_JSON, insertFrom, jsonRows } from './draft-tables.ts'
import { newestCopyState, patienceEnds } from './publish.ts'
import { THING_IS_BACK } from './removal.ts'

// Why the Draft can't go back: ?1 the version that was read, ?2 the live copy,
// ?3 the moment a build asked for has been waited for long enough.
const CANNOT_DISCARD = `SELECT CASE
  WHEN ?1 <> (SELECT version FROM draft) THEN 'Not discarded: the Draft has changed since it was read.'
  WHEN NOT EXISTS (SELECT 1 FROM published WHERE number = ?2)
    THEN 'Not discarded: there is no published copy to go back to.'
  WHEN (SELECT json_extract(site, '$.shape') FROM published WHERE number = ?2) <> ${COPY_SHAPE}
    THEN 'Not discarded: the live copy is in an older form. Ask the developer.'
  WHEN (SELECT state FROM (${newestCopyState(2, 3)})) = 'publishing'
    THEN 'Not discarded: a publish is still on its way. Wait for it to finish.'
END`

// What is saved first: the Draft, and what discarding it can also lose, which
// is Recently removed with all it holds. Every file's row, so that whatever
// either of them names can be found.
const BACKUP = `json_patch(${DRAFT_JSON}, json_object(${jsonRows({ media: 'media' })}, 'removal', json((
  SELECT json_group_array(json_object('id', id, 'kind', kind, 'name', name, 'removed_at', removed_at,
    'removed_by', removed_by, 'contents', json(contents), 'off_site_at', off_site_at)) FROM removal))))`

// The statements below take the live copy's number as ?1.
const LIVE = { holder: 'published', column: 'site', where: 'published.number = ?1' }
const inCopy = (table: string, field: string) => `SELECT json_extract(it.value, '$.${field}')
  FROM published, json_each(published.site, '$.${table}') AS it WHERE published.number = ?1`

// Every Project goes, to come back as the copy has it, except the Unfinished
// ones the copy doesn't have. Those stay, with their Gallery and what opens them.
const GOING = `SELECT id FROM project
  WHERE id IN (SELECT id FROM finished_project) OR id IN (${inCopy('project', 'id')})`
const addresses = (table: string) => `SELECT json_extract(it.value, '$.category'), json_extract(it.value, '$.slug')
  FROM published, json_each(published.site, '$.${table}') AS it WHERE published.number = ?1`
/** Projects that stay, but whose address the copy needs back. */
const IN_THE_WAY = `SELECT id, category, slug FROM project WHERE id NOT IN (${GOING})
  AND ((category, slug) IN (${addresses('project')}) OR (category, slug) IN (${addresses('forward')}))`

/**
 * Puts the Draft back to the copy that is live, and withdraws the newer ones,
 * which never got there. Unfinished Projects stay. The Draft and Recently
 * removed as they were are saved to `backups` first, and if that fails nothing
 * is discarded.
 */
export async function discard(
  run: RunBatch,
  backups: R2Bucket,
  { version, live, now }: { version: number; live: number | null; now: Date },
): Promise<void> {
  const why = [version, live, patienceEnds(now)]
  const refusal = await reasonOf(run, CANNOT_DISCARD, why)
  if (refusal) throw new Error(refusal)

  const [before = [], blocking = []] = await run([
    { sql: `SELECT ${BACKUP} AS draft` },
    { sql: IN_THE_WAY, params: [live] },
  ])
  const moves: Statement[] = []
  for (const { id, category, slug } of blocking) {
    const free = await freeAddress(run, String(category), String(slug), live)
    moves.push({ sql: 'UPDATE project SET slug = ?2 WHERE id = ?1', params: [String(id), free] })
  }

  try {
    await backups.put(`discard/${now.toISOString()}-version-${version}.json`, String(before[0]?.draft), {
      httpMetadata: { contentType: 'application/json' },
    })
  } catch (reason) {
    throw new Error('Not discarded: the backup of the Draft could not be saved.', { cause: reason })
  }

  // The version is checked again, with the changes: what is backed up and
  // moved out of the way above must still be what is there.
  const fromCopy = (table: Parameters<typeof insertFrom>[0], options?: { orIgnore: boolean }) => ({
    sql: insertFrom(table, LIVE, options),
    params: [live],
  })
  const onCopy = (sql: string) => ({ sql, params: [live] })
  try {
    await changeDraft(run, [
      refuseIf(CANNOT_DISCARD, why),
      onCopy(`DELETE FROM piece WHERE id IN (${inCopy('piece', 'id')})
        OR link_project_id IS NULL OR link_project_id IN (${GOING})`),
      // Their Galleries and old addresses go with them (ON DELETE CASCADE).
      onCopy(`DELETE FROM project WHERE id IN (${GOING})`),
      // What a Project that stays holds, and the copy has elsewhere.
      onCopy(`DELETE FROM gallery_entry WHERE id IN (${inCopy('gallery_entry', 'id')})`),
      onCopy(`DELETE FROM forward WHERE (category, slug) IN (${addresses('forward')})`),
      ...moves,
      fromCopy('media', { orIgnore: true }), // files are never changed, only perhaps gone
      fromCopy('project'),
      fromCopy('gallery_entry'),
      fromCopy('forward'),
      fromCopy('piece'),
      fromCopy('placement'),
      { sql: 'UPDATE published SET withdrawn_at = ?2 WHERE number > ?1 AND withdrawn_at IS NULL', params: [live, stamp(now)] },
      { sql: `DELETE FROM removal WHERE ${THING_IS_BACK}` },
      // Whatever the live copy doesn't show may now be used by nothing.
      {
        sql: `UPDATE media SET discarded_at = ?2 WHERE id NOT IN (${inCopy('media', 'id')})`,
        params: [live, stamp(now)],
      },
    ])
  } catch (reason) {
    const refusal = await reasonOf(run, CANNOT_DISCARD, why)
    throw refusal ? new Error(refusal, { cause: reason }) : reason
  }
}
