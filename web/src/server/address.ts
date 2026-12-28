import type { RunBatch } from './database.ts'
import { NEWEST_NUMBER } from './save-copy.ts'

// Projects' addresses. One is not given out again while anything holds it.

/** An address made from a Project's name: ASCII, lower case, words joined by '-'. */
export function slugFrom(name: string): string {
  const plain = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’‘]/g, '')
  return plain.split(/[^a-z0-9]+/).filter(Boolean).join('-') || 'project'
}

// In the Draft, in Recently removed, and on the site: the copy that is live
// (?2) or the one about to be.
const HELD = ['project', 'forward'].flatMap((table) => [
  `SELECT slug FROM ${table} WHERE category = ?1`,
  ...[
    ['removal', 'contents', 'true'],
    ['published', 'site', `(published.number = ?2 OR published.number = ${NEWEST_NUMBER})`],
  ].map(
    ([holder, column, where]) => `SELECT json_extract(it.value, '$.slug') AS slug
      FROM ${holder}, json_each(${holder}.${column}, '$.${table}') AS it
      WHERE ${where} AND json_extract(it.value, '$.category') = ?1`,
  ),
])

/** The address a new or renamed Project in `category` gets: `name`, or `name-2` and so on. */
export async function freeAddress(run: RunBatch, category: string, name: string, live: number | null): Promise<string> {
  const found = await run(HELD.map((sql) => ({ sql, params: sql.includes('?2') ? [category, live] : [category] })))
  const held = new Set(found.flat().map((row) => String(row.slug)))
  const base = slugFrom(name)
  let slug = base
  for (let n = 2; held.has(slug); n++) slug = `${base}-${n}`
  return slug
}
