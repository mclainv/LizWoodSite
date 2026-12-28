import type { CopyTables } from '../src/content/published-copy.ts'
import type { Statement } from '../src/server/database.ts'

type ProjectRow = CopyTables['project'][number]
type Pictures = 'title_media_id' | 'description_media_id'

/**
 * Rows for the Draft's tables. As in a published copy, except that a Project may
 * be Unfinished, and that an Item's picture may say where it can be seen.
 */
export type DraftRows = Omit<CopyTables, 'project' | 'media'> & {
  media: (CopyTables['media'][number] & { visible?: string | null })[]
  project: (Omit<ProjectRow, Pictures> & { [Column in Pictures]: string | null })[]
}

/** Statements that add rows to the Draft, in an order that satisfies every reference between tables. */
export function insertRows(rows: DraftRows): Statement[] {
  const order = ['media', 'project', 'gallery_entry', 'forward', 'piece', 'placement'] as const
  return order.flatMap((table) =>
    rows[table].map((row) => ({
      sql: `INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`,
      params: Object.values(row),
    })),
  )
}
