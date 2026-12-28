import { COPY_SHAPE, type CopyTables } from '../content/published-copy.ts'
import type { RunBatch } from './database.ts'

// Written out in SQL so the database does the copying: a Worker has 10 ms of
// processing for each request.

// Unfinished Projects stay behind, and so does whatever opens them.
const PROJECT = 'finished_project'
const PIECE = `(SELECT * FROM piece WHERE link_project_id IS NULL OR link_project_id IN (SELECT id FROM ${PROJECT}))`
const GALLERY = `(SELECT * FROM gallery_entry WHERE project_id IN (SELECT id FROM ${PROJECT}))`
const FORWARD = `(SELECT * FROM forward WHERE project_id IN (SELECT id FROM ${PROJECT}))`
const PLACEMENT = `(SELECT * FROM placement WHERE piece_id IN (SELECT id FROM ${PIECE}))`
// Only the files this copy shows: a file is deleted once no copy names it.
// D1 allows few SELECTs joined by UNION, hence the list of conditions.
const users = [
  [PROJECT, 'title_media_id'], [PROJECT, 'description_media_id'], [GALLERY, 'media_id'],
  [PIECE, 'media_id'], [PIECE, 'pin_media_id'], [PLACEMENT, 'media_id'],
]
const MEDIA = `(SELECT * FROM media WHERE ${users
  .map(([from, column]) => `id IN (SELECT ${column} FROM ${from} WHERE ${column} IS NOT NULL)`)
  .join(' OR ')})`

const tables: { [Table in keyof CopyTables]: { from: string; order: string; columns: (keyof CopyTables[Table][number] & string)[] } } = {
  media: { from: MEDIA, order: 'id', columns: ['id', 'file', 'kind', 'width', 'height'] },
  project: {
    from: PROJECT,
    order: 'id',
    columns: ['id', 'category', 'slug', 'name', 'title_media_id', 'description_media_id', 'description_text'],
  },
  gallery_entry: {
    from: GALLERY,
    order: 'project_id, position, id',
    columns: ['id', 'project_id', 'media_id', 'alt', 'position'],
  },
  forward: { from: FORWARD, order: 'category, slug', columns: ['category', 'slug', 'project_id'] },
  piece: {
    from: PIECE,
    order: 'id',
    columns: [
      'id', 'board', 'kind', 'media_id', 'alt', 'link_project_id', 'link_board', 'link_url',
      'pin_media_id', 'pin_x', 'pin_y', 'pin_width', 'pin_rotation',
    ],
  },
  placement: {
    from: PLACEMENT,
    order: 'piece_id, arrangement',
    columns: ['piece_id', 'arrangement', 'x', 'y', 'width', 'rotation', 'stack', 'waiting', 'media_id'],
  },
}

const rowsOf = ([table, { from, order, columns }]: [string, (typeof tables)[keyof typeof tables]]) =>
  `'${table}', json((SELECT json_group_array(json_object(${columns.map((c) => `'${c}', ${c}`).join(', ')}))
    FROM (SELECT * FROM ${from} ORDER BY ${order})))`

const COPY = `json_object('shape', ${COPY_SHAPE}, ${Object.entries(tables).map(rowsOf).join(', ')})`

// A Decoration is on one Arrangement and everything else on both, which the
// tables can't insist on by themselves.
const MISPLACED = `SELECT p.id, p.board FROM ${PIECE} p
  WHERE (SELECT count(*) FROM placement WHERE piece_id = p.id) <> CASE p.kind WHEN 'decoration' THEN 1 ELSE 2 END`

/**
 * Saves the Draft as the next published copy and answers with its number. The
 * live site shows it once the site is rebuilt. Unfinished Projects are left
 * out, with what opens them. From here, whatever the copy no longer holds has
 * its 30 days in Recently removed.
 *
 * Refuses, and changes nothing, while a piece is missing from an Arrangement.
 */
export async function saveCopy(run: RunBatch, by: string): Promise<{ number: number }> {
  try {
    const [saved] = await run([
      {
        // With a misplaced piece there is no site to save, and the column's NOT NULL undoes the whole batch.
        sql: `INSERT INTO published (published_by, site)
          SELECT ?, CASE WHEN EXISTS (${MISPLACED}) THEN NULL ELSE ${COPY} END RETURNING number`,
        params: [by],
      },
      { sql: `UPDATE removal SET off_site_at = datetime('now') WHERE off_site_at IS NULL` },
    ])
    return { number: Number(saved?.[0]?.number) }
  } catch (reason) {
    const [misplaced = []] = await run([{ sql: MISPLACED }])
    if (misplaced.length === 0) throw reason
    const list = misplaced.map(({ id, board }) => `${String(id)} (${String(board)})`).join(', ')
    throw new Error(`Not saved: these pieces are missing from an Arrangement: ${list}`, { cause: reason })
  }
}

/** The copy every build shows. */
export const NEWEST_COPY = `SELECT number, site FROM published WHERE withdrawn_at IS NULL ORDER BY number DESC LIMIT 1`
