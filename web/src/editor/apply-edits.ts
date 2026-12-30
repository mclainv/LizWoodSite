import type { Row } from '../server/database.ts'
import { NAMED_BY, type Changeable, type Edits } from './edits.ts'
import type { Draft } from './what-changed.ts'

// What `Edits` do to a Draft, worked out in the browser, so that the page shows
// them at once. The server does the same in SQL (src/server/save-edits.ts).

const TABLES = Object.keys(NAMED_BY) as Changeable[]

const nameOf = (table: Changeable, row: Row) => JSON.stringify(NAMED_BY[table].map((column) => row[column]))

/** One change for each row that `changes` is about. The later wins, column by column. */
export function byName(table: Changeable, changes: Row[]): Map<string, Row> {
  const merged = new Map<string, Row>()
  for (const row of changes) {
    const name = nameOf(table, row)
    merged.set(name, { ...merged.get(name), ...row })
  }
  return merged
}

/** The changes of `edits`, each with the row it is about, if the Draft has that. */
function changesOf(draft: Draft, { change = {} }: Edits) {
  return TABLES.filter((table) => change[table]).map((table) => {
    const rows = new Map((draft[table] as Row[]).map((row) => [nameOf(table, row), row]))
    return { table, changes: [...byName(table, change[table]!)].map(([name, to]) => ({ to, from: rows.get(name) })) }
  })
}

/** Rows that stay as they are stay the same objects. */
export function applyEdits(draft: Draft, { add = {}, change = {} }: Edits): Draft {
  const after: Record<string, unknown> = { ...draft }
  for (const table of ['piece', 'placement', 'gallery_entry'] as const) {
    if (!add[table]) continue
    const known = new Set(draft[table].map((row) => nameOf(table, row)))
    after[table] = [...draft[table], ...add[table].filter((row) => !known.has(nameOf(table, row)))]
  }
  for (const table of TABLES) {
    if (!change[table]) continue
    const changes = byName(table, change[table])
    after[table] = (after[table] as Row[]).map((row) => {
      const to = changes.get(nameOf(table, row))
      return to ? { ...row, ...to } : row
    })
  }
  return after as Draft
}

/** The edits that put back what the changes of `edits` change in this Draft. */
export function undoOf(draft: Draft, edits: Edits): Edits {
  const back = changesOf(draft, edits).map(({ table, changes }) => [
    table,
    changes.flatMap(({ to, from }) => (from ? [Object.fromEntries(Object.keys(to).map((column) => [column, from[column]]))] : [])),
  ])
  return { change: Object.fromEntries(back) as Edits['change'] }
}

/** `first`, and then `then`, as one. */
export function joinEdits(first: Edits, then: Edits): Edits {
  const joined: Record<'add' | 'change', Record<string, Row[]>> = { add: {}, change: {} }
  for (const { add = {}, change = {} } of [first, then]) {
    for (const [table, rows] of Object.entries(add)) joined.add[table] = [...(joined.add[table] ?? []), ...rows]
    for (const [table, rows] of Object.entries(change)) {
      joined.change[table] = [...byName(table as Changeable, [...(joined.change[table] ?? []), ...rows]).values()]
    }
  }
  return joined as Edits
}

/** The changes of `edits` that make any difference to this Draft, or undefined if none does. */
export function differing(draft: Draft, edits: Edits): Edits | undefined {
  const found = changesOf(draft, edits).flatMap(({ table, changes }) => {
    const rows = changes.flatMap(({ to, from }) => {
      if (!from) return []
      const columns = Object.keys(to).filter((column) => to[column] !== from[column])
      const name = NAMED_BY[table].map((column) => [column, to[column]])
      return columns.length > 0 ? [Object.fromEntries([...name, ...columns.map((column) => [column, to[column]])]) as Row] : []
    })
    return rows.length > 0 ? [[table, rows]] : []
  })
  return found.length > 0 ? { change: Object.fromEntries(found) as Edits['change'] } : undefined
}
