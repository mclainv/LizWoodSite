import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { RunBatch } from '../src/server/database.ts'

/** An empty database in memory with the site's tables, to try a load on before anything real is wiped. */
export function rehearsalDatabase(migrations: string): RunBatch {
  const db = new DatabaseSync(':memory:')
  for (const file of readdirSync(migrations).sort()) db.exec(readFileSync(join(migrations, file), 'utf8'))
  return async (statements) => {
    db.exec('BEGIN')
    try {
      const rows = statements.map(({ sql, params = [] }) => db.prepare(sql).all(...params))
      db.exec('COMMIT')
      return rows
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
}
