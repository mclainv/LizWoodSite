import type { Rows } from '../editor/rows.ts'
import { changeDraft, reasonOf, refuseIf, type Refused } from './change-draft.ts'
import type { Row, RunBatch, Statement } from './database.ts'
import { insertFrom, jsonRows, type Table } from './draft-tables.ts'
import { onSite } from './save-copy.ts'

// Removing and restoring. One row of `removal` holds everything a removal took,
// by table, and the database moves it both ways in one transaction.

/** What Liz can remove, named as its table. */
export const REMOVABLE = ['project', 'gallery_entry', 'piece'] as const
export type Removable = (typeof REMOVABLE)[number]

export type Removal = {
  id: string
  kind: Removable
  /** Set by the publish that took it off the site: its 30 days count from here. */
  off_site_at: string | null
  /** Everything it took, with the files that shows. */
  rows: Rows
}

const ITS_FILES = `(SELECT * FROM media WHERE id IN (SELECT value FROM json_tree(contents) WHERE key LIKE '%media_id'))`
/** The JSON of `Removal[]`, the newest first. */
export const RECENTLY_REMOVED = `SELECT json_group_array(json_object('id', id, 'kind', kind, 'off_site_at', off_site_at,
    'rows', json_patch(contents, json_object(${jsonRows({ media: ITS_FILES })})))) AS removed
  FROM (SELECT * FROM removal ORDER BY removed_at DESC, rowid DESC)`

/** True of an entry of `removal` whose thing is in the Draft again. */
export const THING_IS_BACK = REMOVABLE.map(
  (kind) => `kind = '${kind}' AND json_extract(contents, '$.${kind}[0].id') IN (SELECT id FROM ${kind})`,
).join(' OR ')

// What each removal is called and takes, ?1 being the id of the thing removed.
const WHAT: Record<Removable, { name: string; takes: Partial<Record<Table, string>> }> = {
  piece: {
    name: `SELECT CASE WHEN alt <> '' THEN alt ELSE
        CASE kind WHEN 'item' THEN 'An Item' WHEN 'label' THEN 'A Label' WHEN 'decoration' THEN 'A Decoration'
        ELSE 'A Fixture' END
      END || ', on the ' || board || ' Board' FROM piece WHERE id = ?1`,
    takes: {
      piece: '(SELECT * FROM piece WHERE id = ?1)',
      placement: '(SELECT * FROM placement WHERE piece_id = ?1)',
    },
  },
  gallery_entry: {
    name: `SELECT CASE WHEN g.alt <> '' THEN g.alt WHEN m.kind = 'video' THEN 'A video' ELSE 'A picture' END
        || ', in the Gallery of ' || p.name
      FROM gallery_entry g JOIN project p ON p.id = g.project_id JOIN media m ON m.id = g.media_id WHERE g.id = ?1`,
    takes: { gallery_entry: '(SELECT * FROM gallery_entry WHERE id = ?1)' },
  },
  project: {
    name: 'SELECT name FROM project WHERE id = ?1',
    takes: {
      project: '(SELECT * FROM project WHERE id = ?1)',
      gallery_entry: '(SELECT * FROM gallery_entry WHERE project_id = ?1)',
      forward: '(SELECT * FROM forward WHERE project_id = ?1)',
      piece: '(SELECT * FROM piece WHERE link_project_id = ?1)',
      placement: '(SELECT * FROM placement WHERE piece_id IN (SELECT id FROM piece WHERE link_project_id = ?1))',
    },
  },
}

// A Project on the site, or about to be, can't be left with an empty Gallery:
// the next publish would drop it without anyone removing it. ?2 is the live copy.
const LAST_IN_GALLERY = `SELECT 'This is the only thing in the Gallery of ' || p.name
    || ', which is on the site. Add another first, or remove the whole Project.'
  FROM gallery_entry g JOIN project p ON p.id = g.project_id
  WHERE g.id = ?1
    AND NOT EXISTS (SELECT 1 FROM gallery_entry WHERE project_id = p.id AND id <> g.id)
    AND EXISTS (SELECT 1 FROM ${onSite('project', 2)} AND json_extract(shown.value, '$.id') = p.id)`

/**
 * Takes something out of the Draft and into Recently removed, as the entry
 * `removal`. A Project takes what opens it with it.
 */
export async function remove(
  run: RunBatch,
  { kind, id, removal = crypto.randomUUID(), by, live }: {
    kind: Removable
    id: string
    /** The Editor makes this up, so that it can restore the thing though no answer came. */
    removal?: string
    by: string
    live: number | null
  },
): Promise<{ removal: string; version: number } | Refused> {
  const { name, takes } = WHAT[kind]
  const guard = kind === 'gallery_entry' ? [refuseIf(LAST_IN_GALLERY, [id, live])] : []
  try {
    const { version } = await changeDraft(run, [
      ...guard,
      // If there is no such thing its name is NULL, which undoes the batch.
      {
        sql: `INSERT INTO removal (id, kind, name, removed_by, contents)
          VALUES (?2, ?3, (${name}), ?4, json_object(${jsonRows(takes)}))`,
        params: [id, removal, kind, by],
      },
      // Whatever belongs to it goes too (ON DELETE CASCADE).
      { sql: `DELETE FROM ${kind} WHERE id = ?1`, params: [id] },
    ])
    return { removal, version }
  } catch (reason) {
    const [[found] = []] = await run([{ sql: `SELECT 1 AS found FROM ${kind} WHERE id = ?1`, params: [id] }])
    if (!found) return { refused: 'That is not in the Draft any more.' }
    const refused = kind === 'gallery_entry' ? await reasonOf(run, LAST_IN_GALLERY, [id, live]) : undefined
    if (refused) return { refused }
    throw reason
  }
}

/** The addresses the entry `r` would bring back that a row of `table` now holds. Only a Project's entry has any. */
const taken = (held: 'project' | 'forward', table: 'project' | 'forward') => `SELECT it.value
  FROM json_each(r.contents, '$.${held}') AS it JOIN ${table} AS now
    ON now.category = json_extract(it.value, '$.category') AND now.slug = json_extract(it.value, '$.slug')`

const NEEDED = `coalesce(json_extract(r.contents, '$.gallery_entry[0].project_id'),
  json_extract(r.contents, '$.piece[0].link_project_id'))`

// Why the entry ?1 can't come back.
const CANNOT_RESTORE = `SELECT CASE
    WHEN EXISTS (${taken('project', 'project')}) OR EXISTS (${taken('project', 'forward')})
        OR EXISTS (${taken('forward', 'project')}) OR EXISTS (${taken('forward', 'forward')})
      THEN 'Another Project has since taken the address of ' || r.name || ', so it can''t come back there.'
    WHEN r.kind <> 'project' AND ${NEEDED} NOT IN (SELECT id FROM project)
      THEN coalesce(
        (SELECT 'Restore ' || name || ' first: this belongs to it.' FROM removal
          WHERE kind = 'project' AND json_extract(contents, '$.project[0].id') = ${NEEDED}),
        'The Project this belongs to is no longer there.')
  END FROM removal AS r WHERE r.id = ?1`

/** Puts back everything one removal took. */
export async function restore(run: RunBatch, removal: string): Promise<{ version: number } | Refused> {
  const from = { holder: 'removal', column: 'contents', where: 'removal.id = ?1' }
  // In an order that satisfies every reference between tables.
  const tables = ['project', 'gallery_entry', 'forward', 'piece', 'placement'] as const
  const statements: Statement[] = [
    refuseIf(CANNOT_RESTORE, [removal]),
    // What opens a Project may be on the Board again already, put back by a
    // discard: it stays as it is.
    ...tables.map((table) => ({
      sql: insertFrom(table, from, { orIgnore: table === 'piece' || table === 'placement' }),
      params: [removal],
    })),
    { sql: 'DELETE FROM removal WHERE id = ?1 RETURNING id', params: [removal] },
  ]
  let done: { version: number; rows: Row[][] }
  try {
    done = await changeDraft(run, statements)
  } catch (reason) {
    const refused = await reasonOf(run, CANNOT_RESTORE, [removal])
    if (refused) return { refused }
    throw reason
  }
  if (!done.rows.at(-1)?.length) return { refused: 'That is no longer in Recently removed.' }
  return { version: done.version }
}
