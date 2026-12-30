import { NAMED_BY, isBlank, type Changeable, type Edits } from '../editor/edits.ts'
import { changeDraft, reasonOf, refuseIf } from './change-draft.ts'
import type { Row, RunBatch } from './database.ts'
import { changeSent, insertSent } from './draft-tables.ts'
import { onSite } from './save-copy.ts'

export type Saved = {
  /** The Draft's new version. */
  version: number
  /** What was to be changed but is not in the Draft any more, by id. The rest was saved. */
  gone: string[]
}
/** Why these edits can't be saved, for Liz to read. Trying again won't help; after an error it may. */
export type Refused = { refused: string }

// ?1 to ?3 are lists of ids: files that have to be pictures, Projects that have
// to be there, and Projects that lose something a finished one has. ?4 is the live copy.
const listed = (parameter: number) => `(SELECT value FROM json_each(?${parameter}))`
const CANNOT_SAVE = `SELECT CASE
  WHEN EXISTS (SELECT 1 FROM media WHERE id IN ${listed(1)} AND kind = 'video') THEN 'A video can only go in a Gallery.'
  WHEN EXISTS (SELECT 1 FROM ${listed(2)} WHERE value NOT IN (SELECT id FROM project)) THEN 'That Project has been removed.'
  ELSE (SELECT name || ' is on the site, so it has to keep its title picture and its Description. They can be swapped for others.'
    FROM project WHERE id IN ${listed(3)}
      AND EXISTS (SELECT 1 FROM ${onSite('project', 4)} AND json_extract(shown.value, '$.id') = project.id))
END`

/** Saves what the Editor changed: all of it, or none. Saving the same edits again does no harm. */
export async function saveEdits(
  run: RunBatch,
  { add = {}, change = {} }: Edits,
  { categories, live }: { categories: { slug: string }[]; live: number | null },
): Promise<Saved | Refused> {
  checkPlaces(add)
  checkBoards([...(add.piece ?? []), ...(change.piece ?? [])], ['home', 'about', ...categories.map(({ slug }) => slug)])

  const added = (['piece', 'placement', 'gallery_entry'] as const).filter((table) => add[table]?.length)
  const changes = (Object.keys(NAMED_BY) as Changeable[])
    .map((table) => ({ table, rows: byName(table, change[table] ?? []) }))
    .filter(({ rows }) => rows.size > 0)
  const why = [...named({ add, change }).map((ids) => JSON.stringify(ids)), live]
  let saved: Awaited<ReturnType<typeof changeDraft>>
  try {
    saved = await changeDraft(run, [
      ...added.map((table) => ({ sql: insertSent(table), params: [JSON.stringify({ [table]: add[table] })] })),
      ...changes.map(({ table, rows }) => ({ sql: changeSent(table), params: [JSON.stringify({ [table]: [...rows.values()] })] })),
      refuseIf(CANNOT_SAVE, why),
    ])
  } catch (reason) {
    const refused = await reasonOf(run, CANNOT_SAVE, why)
    if (refused) return { refused }
    throw reason
  }
  const gone = changes.flatMap(({ table, rows }, i) => {
    for (const name of byName(table, saved.rows[added.length + i]!).keys()) rows.delete(name)
    return [...rows.values()].map((row) => String(row[NAMED_BY[table][0]]))
  })
  return { version: saved.version, gone: [...new Set(gone)] }
}

/** The three lists that CANNOT_SAVE looks at. */
function named({ add = {}, change = {} }: Edits): (string | null)[][] {
  const pieces = [...(add.piece ?? []), ...(change.piece ?? [])]
  const projects = change.project ?? []
  const present = (ids: (string | null | undefined)[]) => ids.filter((id) => id != null)
  return [
    present([
      ...(add.piece ?? []).map((p) => p.media_id),
      ...(add.placement ?? []).map((p) => p.media_id),
      ...pieces.map((p) => p.pin_media_id),
      ...projects.flatMap((p) => [p.title_media_id, p.description_media_id]),
    ]),
    present([...pieces.map((p) => p.link_project_id), ...(add.gallery_entry ?? []).map((e) => e.project_id)]),
    projects
      .filter((p) => p.title_media_id === null || p.description_media_id === null || isBlank(p.description_text ?? '-'))
      .map((p) => p.id),
  ]
}

/** Every piece but a Decoration is on both Arrangements, which the tables can't insist on. */
function checkPlaces({ piece = [], placement = [] }: NonNullable<Edits['add']>) {
  const places = new Map(piece.map(({ id }) => [id, new Set<string>()]))
  for (const { piece_id, arrangement } of placement) {
    const its = places.get(piece_id)
    if (!its) throw new Error(`Not saved: a place for ${piece_id}, which is not a new piece.`)
    its.add(arrangement)
  }
  for (const { id, kind } of piece) {
    const [wanted, where] = kind === 'decoration' ? [1, 'one Arrangement'] : [2, 'both Arrangements']
    if (places.get(id)!.size !== wanted) throw new Error(`Not saved: ${id} has to be on ${where}.`)
  }
}

/** Boards are in the code, so the tables don't know them. */
function checkBoards(pieces: { id: string; board?: string; link_board?: string | null }[], boards: string[]) {
  for (const { id, board, link_board } of pieces) {
    const unknown = [board, link_board].find((one) => one != null && !boards.includes(one))
    if (unknown != null) throw new Error(`Not saved: ${id} names the Board ${unknown}, which does not exist.`)
  }
}

/** One change for each row it is about: a statement would make only one of several. The later wins, column by column. */
function byName(table: Changeable, changes: Row[]): Map<string, Row> {
  const merged = new Map<string, Row>()
  for (const row of changes) {
    const name = JSON.stringify(NAMED_BY[table].map((column) => row[column]))
    merged.set(name, { ...merged.get(name), ...row })
  }
  return merged
}
