import { COPY_SHAPE, type CopyTables } from '../content/published-copy.ts'
import { CHANGEABLE, NAMED_BY, type Changeable } from '../editor/edits.ts'

// The Draft's tables as JSON, and back. Written out in SQL so the database does
// the copying: a Worker has 10 ms of processing for each request.

export type Table = keyof CopyTables
/** For each table, what to read its rows from: its name, or a query in brackets. */
export type Sources = Record<Exclude<Table, 'media'>, string>

const tables: { [T in Table]: { order: string; columns: (keyof CopyTables[T][number] & string)[] } } = {
  media: { order: 'id', columns: ['id', 'file', 'kind', 'width', 'height', 'visible'] },
  project: {
    order: 'id',
    columns: ['id', 'category', 'slug', 'name', 'title_media_id', 'description_media_id', 'description_text'],
  },
  gallery_entry: { order: 'project_id, position, id', columns: ['id', 'project_id', 'media_id', 'alt', 'position'] },
  forward: { order: 'category, slug', columns: ['category', 'slug', 'project_id'] },
  piece: {
    order: 'id',
    columns: [
      'id', 'board', 'kind', 'media_id', 'alt', 'link_project_id', 'link_board', 'link_url',
      'pin_media_id', 'pin_x', 'pin_y', 'pin_width', 'pin_rotation',
    ],
  },
  placement: {
    order: 'piece_id, arrangement',
    columns: ['piece_id', 'arrangement', 'x', 'y', 'width', 'rotation', 'stack', 'waiting', 'media_id'],
  },
}

/** The columns of a whole row. */
export const columnsOf = (table: Table): readonly string[] => tables[table].columns

/** Arguments for `json_object`: each table's name and its rows. */
export function jsonRows(from: Partial<Record<Table, string>>): string {
  return (Object.keys(from) as Table[])
    .map((table) => {
      const { columns, order } = tables[table]
      return `'${table}', json((SELECT json_group_array(json_object(${columns.map((c) => `'${c}', ${c}`).join(', ')}))
        FROM (SELECT * FROM ${from[table]} ORDER BY ${order})))`
    })
    .join(', ')
}

/** The whole site in the form of a published copy: the given rows, and the files they use. */
export function copyJson(from: Sources): string {
  const users = [
    [from.project, 'title_media_id'], [from.project, 'description_media_id'], [from.gallery_entry, 'media_id'],
    [from.piece, 'media_id'], [from.piece, 'pin_media_id'], [from.placement, 'media_id'],
  ]
  // D1 allows few SELECTs joined by UNION, hence the list of conditions.
  const media = `(SELECT * FROM media WHERE ${users
    .map(([source, column]) => `id IN (SELECT ${column} FROM ${source} WHERE ${column} IS NOT NULL)`)
    .join(' OR ')})`
  return `json_object('shape', ${COPY_SHAPE}, ${jsonRows({ media, ...from })})`
}

/** The whole Draft in the same form, Unfinished Projects and all. */
export const DRAFT_JSON = copyJson({
  project: 'project',
  gallery_entry: 'gallery_entry',
  forward: 'forward',
  piece: 'piece',
  placement: 'placement',
})

/**
 * Adds to a table the rows that a stored JSON holds for it. `column` of `holder`
 * is the JSON, and `where` picks the one row of `holder`.
 */
export function insertFrom(
  table: Table,
  { holder, column, where }: { holder: string; column: string; where: string },
  { orIgnore = false } = {},
): string {
  const { columns } = tables[table]
  return `INSERT ${orIgnore ? 'OR IGNORE ' : ''}INTO ${table} (${columns.join(', ')})
    SELECT ${columns.map((c) => `json_extract(it.value, '$.${c}')`).join(', ')}
    FROM ${holder}, json_each(${holder}.${column}, '$.${table}') AS it WHERE ${where}`
}

/**
 * Changes rows of a table as the JSON in ?1 says, which lists them under the
 * table's name: columns it leaves out stay as they are. Answers with what names
 * each row it found.
 */
export function changeSent(table: Changeable): string {
  const sent = (column: string) => `json_extract(it.value, '$.${column}')`
  const set = CHANGEABLE[table].map(
    (c) => `${c} = CASE WHEN json_type(it.value, '$.${c}') IS NULL THEN ${table}.${c} ELSE ${sent(c)} END`,
  )
  const named = NAMED_BY[table]
  return `UPDATE ${table} SET ${set.join(', ')} FROM json_each(?1, '$.${table}') AS it
    WHERE ${named.map((c) => `${table}.${c} = ${sent(c)}`).join(' AND ')} RETURNING ${named.join(', ')}`
}

/** Adds to a table the rows that the JSON in ?1 lists under its name, except those it already has. */
export function insertSent(table: Table): string {
  const { columns } = tables[table]
  // The WHERE is for SQLite, which would take ON for a join's.
  return `INSERT INTO ${table} (${columns.join(', ')})
    SELECT ${columns.map((c) => `json_extract(it.value, '$.${c}')`).join(', ')}
    FROM json_each(?1, '$.${table}') AS it WHERE true ON CONFLICT DO NOTHING`
}
