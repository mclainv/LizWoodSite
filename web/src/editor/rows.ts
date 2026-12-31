import type { Removable } from '../server/removal.ts'
import type { Row } from '../server/database.ts'
import { NAMED_BY } from './edits.ts'
import type { Draft } from './what-changed.ts'

// What comes and goes whole: a piece, a Gallery entry or a Project, each with
// everything that belongs to it, as the server has it in src/server/removal.ts.

/** By its kind as well: on the old site's Boards, a Project and a piece that opens it have the same id. */
export type Thing = { kind: Removable; id: string }

/** Rows of the Draft, by table, with the files they show: the server lists only files in use. */
export type Rows = Partial<Omit<Draft, 'shape'>>

const NAMES = { ...NAMED_BY, media: ['id'], forward: ['category', 'slug'] } as const
const TABLES = Object.keys(NAMES) as (keyof typeof NAMES)[]
const nameOf = (table: keyof typeof NAMES, row: Row) => JSON.stringify(NAMES[table].map((column) => row[column]))

function belongingTo(draft: Draft, kind: Removable, id: string): Rows {
  if (kind === 'gallery_entry') return { gallery_entry: draft.gallery_entry.filter((entry) => entry.id === id) }
  const piece = draft.piece.filter((one) => (kind === 'piece' ? one.id : one.link_project_id) === id)
  const pieces = new Set(piece.map((one) => one.id))
  const placement = draft.placement.filter((place) => pieces.has(place.piece_id))
  if (kind === 'piece') return { piece, placement }
  return {
    project: draft.project.filter((project) => project.id === id),
    gallery_entry: draft.gallery_entry.filter((entry) => entry.project_id === id),
    forward: draft.forward.filter((forward) => forward.project_id === id),
    piece,
    placement,
  }
}

/** The files of this Draft that any of `rows` names, whatever table they are of. */
export function filesOf(draft: Draft, rows: Record<string, Row[] | undefined>): Draft['media'] {
  const used = new Set(
    Object.values(rows).flatMap((ofTable = []) =>
      ofTable.flatMap((row) => Object.entries(row).flatMap(([column, value]) => (column.endsWith('media_id') ? [value] : []))),
    ),
  )
  return draft.media.filter(({ id }) => used.has(id))
}

export function rowsOf(draft: Draft, kind: Removable, id: string): Rows {
  const rows = belongingTo(draft, kind, id)
  return { ...rows, media: filesOf(draft, rows) }
}

export function without(draft: Draft, kind: Removable, id: string): Draft {
  const after: Record<string, unknown> = { ...draft }
  for (const [table, rows] of Object.entries(belongingTo(draft, kind, id))) {
    const going = new Set<unknown>(rows)
    after[table] = (draft[table as keyof Rows] as Row[]).filter((row) => !going.has(row))
  }
  return after as Draft
}

/** Rows already there stay as they are. */
export function withRows(draft: Draft, rows: Rows): Draft {
  const after: Record<string, unknown> = { ...draft }
  for (const table of TABLES) {
    if (!rows[table]?.length) continue
    const known = new Set((draft[table] as Row[]).map((row) => nameOf(table, row)))
    after[table] = [...draft[table], ...(rows[table] as Row[]).filter((row) => !known.has(nameOf(table, row)))]
  }
  return after as Draft
}
