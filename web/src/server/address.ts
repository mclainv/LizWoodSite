import type { RunBatch } from './database.ts'
import { onSite } from './save-copy.ts'

// Projects' addresses. One is not given out again while anything holds it.

/** An address made from a Project's name: ASCII, lower case, words joined by '-'. */
export function slugFrom(name: string): string {
  const plain = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’‘]/g, '')
  return plain.split(/[^a-z0-9]+/).filter(Boolean).join('-') || 'project'
}

// In the Draft, in Recently removed, and on the site: the copy that is live
// (?2) or the one about to be. Each with the Project that holds it.
const HELD = (['project', 'forward'] as const).flatMap((table) => {
  const id = table === 'project' ? 'id' : 'project_id'
  const inJson = (row: string) => `SELECT json_extract(${row}, '$.slug') AS slug, json_extract(${row}, '$.${id}') AS project`
  return [
    `SELECT slug, ${id} AS project FROM ${table} WHERE category = ?1`,
    `${inJson('it.value')} FROM removal, json_each(removal.contents, '$.${table}') AS it
      WHERE json_extract(it.value, '$.category') = ?1`,
    `${inJson('shown.value')} FROM ${onSite(table, 2)} AND json_extract(shown.value, '$.category') = ?1`,
  ]
})

/**
 * The address a Project in `category` gets: `name`, or `name-2` and so on. One
 * that only `project` itself holds is free to it.
 */
export async function freeAddress(
  run: RunBatch,
  category: string,
  name: string,
  live: number | null,
  project?: string,
): Promise<string> {
  const found = await run(HELD.map((sql) => ({ sql, params: sql.includes('?2') ? [category, live] : [category] })))
  const held = new Set(found.flat().filter((row) => row.project !== project).map((row) => String(row.slug)))
  const base = slugFrom(name)
  let slug = base
  for (let n = 2; held.has(slug); n++) slug = `${base}-${n}`
  return slug
}
