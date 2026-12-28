import { env } from 'cloudflare:workers'
import { insertRows } from '../build/draft-rows.ts'
import { onBinding } from '../src/server/database.ts'
import { draft } from './draft.ts'

// For the Worker tests: the local database, holding the test site's Draft.

// Given by vitest.config.ts, for the tests only. Not run through the helper in
// `cloudflare:test`: importing that loads the whole app, which Vitest can't build.
const { MIGRATIONS } = env as unknown as { MIGRATIONS: { name: string; queries: string[] }[] }

export const run = onBinding(env.DB)

export async function migrate() {
  for (const { queries } of MIGRATIONS) await run(queries.map((sql) => ({ sql })))
}

export async function loadTestSite() {
  const tables = ['placement', 'piece', 'forward', 'gallery_entry', 'project', 'media', 'removal', 'published']
  await run([
    ...tables.map((table) => ({ sql: `DELETE FROM ${table}` })),
    { sql: `DELETE FROM sqlite_sequence` }, // copies are numbered from 1 again
    { sql: `UPDATE draft SET version = 0` },
    ...insertRows(draft),
  ])
}

/** The rows of one query. */
export async function rows(sql: string, ...params: (string | number | null)[]) {
  const [found = []] = await run([{ sql, params }])
  return found
}
