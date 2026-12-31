import type { Row, RunBatch, Statement } from './database.ts'

// Everything that writes to the Draft comes through here, so that its version
// can be trusted: two people looking at the same number see the same Draft.

/** Why something can't be done, for Liz to read. Trying again won't help; after an error it may. */
export type Refused = { refused: string }

/** Someone who acts on a list of the Draft's changes has to have seen the Draft as it is. */
export const HAS_CHANGED = 'The Draft has just changed. Look through it again first.'

/**
 * Runs statements that change the Draft, and counts the change. All of it
 * happens, or none. Answers with each statement's rows and the Draft's new
 * version: whoever read the one before it knows that nobody else changed
 * anything meanwhile.
 */
export async function changeDraft(run: RunBatch, statements: Statement[]): Promise<{ version: number; rows: Row[][] }> {
  const rows = await run([...statements, { sql: 'UPDATE draft SET version = version + 1 RETURNING version' }])
  return { version: Number(rows.pop()?.[0]?.version), rows }
}

/**
 * A statement that undoes its whole batch when `reason` answers with anything.
 * `reason` is a SELECT of one value, NULL when there is nothing against it, so
 * the same query can say afterwards why the batch was refused.
 */
export const refuseIf = (reason: string, params: Statement['params']): Statement => ({
  // A NULL version breaks the column's NOT NULL.
  sql: `UPDATE draft SET version = CASE WHEN (${reason}) IS NULL THEN version END`,
  params,
})

/** What `reason` has to say, or undefined when it has nothing against it. */
export async function reasonOf(run: RunBatch, reason: string, params: Statement['params']): Promise<string | undefined> {
  const [[row] = []] = await run([{ sql: `SELECT (${reason}) AS reason`, params }])
  return typeof row?.reason === 'string' ? row.reason : undefined
}
