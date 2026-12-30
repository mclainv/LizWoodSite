import { stamp, type Row, type RunBatch } from './database.ts'

// Once a day: clears out what is past its 30 days (docs/adr/0004), and on
// Mondays saves everything. Each step leaves the database right on its own, so
// the job may stop anywhere and be run again.

const KEPT_MS = 30 * 24 * 60 * 60 * 1000
/** As many as the bucket takes in one call. */
const FILES_A_DAY = 1000

export async function dailyJob({ run, media, backups, live, now }: {
  run: RunBatch
  media: R2Bucket
  backups: R2Bucket
  /** The number of the copy the site shows, if this deployment knows it. */
  live: number | null
  now: Date
}): Promise<void> {
  // Before anything is dropped.
  if (now.getUTCDay() === 1) await exportTables(run, backups, now)
  await dropOld(run, live, now)
  await deleteUnusedFiles(run, media, stamp(new Date(now.getTime() - KEPT_MS)))
}

/** Every table, as JSON the database makes: one object for each row. */
async function exportTables(run: RunBatch, backups: R2Bucket, now: Date) {
  const [columns = []] = await run([
    {
      sql: `SELECT t.name AS of_table, c.name AS name FROM sqlite_master AS t, pragma_table_info(t.name) AS c
        WHERE t.type = 'table' AND t.name NOT GLOB 'sqlite_*' AND t.name NOT GLOB '_cf_*' ORDER BY t.name, c.cid`,
    },
  ])
  const tables = new Map<string, string[]>()
  for (const { of_table, name } of columns) {
    tables.set(String(of_table), [...(tables.get(String(of_table)) ?? []), String(name)])
  }
  const rows = await run(
    [...tables].map(([table, its]) => ({
      sql: `SELECT json_object(${its.map((name) => `'${name}', "${name}"`).join(', ')}) AS row FROM "${table}"`,
    })),
  )
  const json = [...tables.keys()].map((table, i) => `${JSON.stringify(table)}:[${rows[i]!.map(({ row }) => String(row)).join(',')}]`)
  await backups.put(`export/${now.toISOString()}.json`, `{${json.join(',')}}`, {
    httpMetadata: { contentType: 'application/json' },
  })
}

async function dropOld(run: RunBatch, live: number | null, now: Date) {
  const cutoff = stamp(new Date(now.getTime() - KEPT_MS))
  await run([{ sql: 'DELETE FROM removal WHERE off_site_at <= ?1', params: [cutoff] }])
  // Which copies matter depends on which is live.
  if (live === null) return
  await run([
    { sql: 'UPDATE published SET live_at = ?1 WHERE number = ?2 AND live_at IS NULL', params: [stamp(now), live] },
    // A copy stopped being live, at the latest, when a later one was found live.
    // The live one stays, and so do the newest two that could be built.
    {
      sql: `DELETE FROM published WHERE number <> ?1
        AND number NOT IN (SELECT number FROM published WHERE withdrawn_at IS NULL ORDER BY number DESC LIMIT 2)
        AND (withdrawn_at <= ?2
          OR EXISTS (SELECT 1 FROM published AS later WHERE later.number > published.number AND later.live_at <= ?2))`,
      params: [live, cutoff],
    },
  ])
}

// Everywhere a file can be in use: the Draft, Recently removed, and the copies,
// each of which lists its files.
const inRemovals = (table: string, column: string) => `SELECT json_extract(it.value, '$.${column}') AS used
  FROM removal, json_each(removal.contents, '$.${table}') AS it`
const UNUSED = [
  ...[
    ['project', 'title_media_id'], ['project', 'description_media_id'], ['gallery_entry', 'media_id'],
    ['piece', 'media_id'], ['piece', 'pin_media_id'], ['placement', 'media_id'],
  ].flatMap(([table = '', column = '']) => [`SELECT ${column} AS used FROM ${table}`, inRemovals(table, column)]),
  `SELECT json_extract(it.value, '$.id') AS used FROM published, json_each(published.site, '$.media') AS it`,
]
  .map((uses) => `id NOT IN (SELECT used FROM (${uses}) WHERE used IS NOT NULL)`)
  .concat('ready IS NULL')
  .join(' AND ')

async function deleteUnusedFiles(run: RunBatch, media: R2Bucket, cutoff: string) {
  // The row goes first, in the statement that looks for its uses: nothing can
  // start using a file in between.
  const [gone = []] = await run([
    {
      sql: `DELETE FROM media WHERE id IN
        (SELECT id FROM media WHERE max(added_at, coalesce(discarded_at, '')) <= ?1 AND ${UNUSED}
          LIMIT ${FILES_A_DAY}) RETURNING *`,
      params: [cutoff],
    },
  ])
  if (gone.length === 0) return
  try {
    await media.delete(gone.map((row) => String(row.file)))
  } catch (reason) {
    await putBack(run, gone) // so that tomorrow tries again
    throw reason
  }
}

async function putBack(run: RunBatch, rows: Row[]) {
  const columns = Object.keys(rows[0]!)
  await run([
    {
      sql: `INSERT OR IGNORE INTO media (${columns.join(', ')})
        SELECT ${columns.map((c) => `json_extract(value, '$.${c}')`).join(', ')} FROM json_each(?1)`,
      params: [JSON.stringify(rows)],
    },
  ])
}
