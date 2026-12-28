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

/**
 * Saves the Draft as the next published copy and answers with its number. The
 * live site shows it once the site is rebuilt. Unfinished Projects are left
 * out, with what opens them. From here, whatever the copy no longer holds has
 * its 30 days in Recently removed.
 *
 * Refuses, and changes nothing, if the site could not be built from the copy.
 * The error names each piece or Project at fault.
 */
export async function saveCopy(run: RunBatch, by: string, categories: { slug: string }[]): Promise<{ number: number }> {
  const slugs = JSON.stringify(categories.map(({ slug }) => slug))
  try {
    const [saved] = await run([
      {
        // With a problem there is no site to save, and the column's NOT NULL undoes the whole batch.
        sql: `INSERT INTO published (published_by, site)
          SELECT ?2, CASE WHEN EXISTS (${PROBLEMS}) THEN NULL ELSE ${COPY} END RETURNING number`,
        params: [slugs, by],
      },
      { sql: `UPDATE removal SET off_site_at = datetime('now') WHERE off_site_at IS NULL` },
    ])
    return { number: Number(saved?.[0]?.number) }
  } catch (reason) {
    const [problems = []] = await run([{ sql: PROBLEMS, params: [slugs] }])
    if (problems.length === 0) throw reason
    const list = problems.map(({ who, problem }) => `${String(who)} ${String(problem)}`).join('; ')
    throw new Error(`Not saved: ${list}.`, { cause: reason })
  }
}

/** The copy every build shows. */
export const NEWEST_COPY = `SELECT number, site FROM published WHERE withdrawn_at IS NULL ORDER BY number DESC LIMIT 1`
