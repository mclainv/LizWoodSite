export type Statement = { sql: string; params?: (string | number | null)[] }
export type Row = Record<string, unknown>

/**
 * Runs statements in order as one transaction: all of them happen, or none.
 * Answers with each statement's rows. The Worker, the tests and the scripts
 * that reach a database over the network each have their own way to do this.
 */
export type RunBatch = (statements: Statement[]) => Promise<Row[][]>

/** A moment as the database writes it, the same form as `datetime('now')`: UTC, to the second. */
export const stamp = (at: Date) => at.toISOString().slice(0, 19).replace('T', ' ')

export const onBinding =
  (db: D1Database): RunBatch =>
  async (statements) => {
    const results = await db.batch<Row>(statements.map(({ sql, params = [] }) => db.prepare(sql).bind(...params)))
    return results.map((result) => result.results)
  }
