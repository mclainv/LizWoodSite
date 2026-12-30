import { CHANGEABLE, NAMED_BY, type Changeable, type Edits } from '../editor/edits.ts'
import { columnsOf, type Table } from './draft-tables.ts'
import { REMOVABLE, type Removable } from './removal.ts'

// What the Editor's page sends is checked before anything is done with it.

const refuse = () => new Error('Bad request.')

function fields(data: unknown): Record<string, unknown> {
  if (typeof data !== 'object' || data === null) throw refuse()
  return data as Record<string, unknown>
}
function text(value: unknown): string {
  if (typeof value !== 'string' || value === '' || value.length > 200) throw refuse()
  return value
}

export function versionInput(data: unknown): { version: number } {
  const { version } = fields(data)
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) throw refuse()
  return { version }
}

export function removeInput(data: unknown): { kind: Removable; id: string; removal: string } {
  const { kind, id, removal } = fields(data)
  const known = REMOVABLE.find((one) => one === kind)
  if (!known) throw refuse()
  return { kind: known, id: text(id), removal: text(removal) }
}

export const restoreInput = (data: unknown): { removal: string } => ({ removal: text(fields(data).removal) })

/** A Project's name. */
function name(value: unknown): string {
  if (typeof value !== 'string') throw refuse()
  return text(value.trim())
}
export function newProjectInput(data: unknown): { id: string; category: string; name: string } {
  const sent = fields(data)
  return { id: text(sent.id), category: text(sent.category), name: name(sent.name) }
}

export function moveProjectInput(data: unknown): { id: string; category: string } {
  const { id, category } = fields(data)
  return { id: text(id), category: text(category) }
}

type Check = (value: unknown) => string | number | null
const number = (value: unknown) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw refuse()
  return value
}
const size = (value: unknown) => {
  if (number(value) <= 0) throw refuse()
  return number(value)
}
const words = (most: number) => (value: unknown) => {
  if (typeof value !== 'string' || value.length > most) throw refuse()
  return value
}
const oneOf = <Known extends string | number>(...known: Known[]) => (value: unknown) => {
  const found = known.find((one) => one === value)
  if (found === undefined) throw refuse()
  return found
}
/** An outside address, which visitors' browsers will open. */
const address = (value: unknown) => {
  if (!URL.canParse(words(2000)(value)) || !['http:', 'https:', 'mailto:'].includes(new URL(String(value)).protocol)) throw refuse()
  return String(value)
}
const orNull = (check: Check): Check => (value) => (value === null ? null : check(value))

// By the name of the column, which means the same in every table. Where a NULL
// is allowed here and shouldn't be, the tables refuse it.
const CHECKS: Record<string, Check> = {
  id: text, piece_id: text, project_id: text, board: text,
  media_id: orNull(text), pin_media_id: orNull(text), title_media_id: orNull(text), description_media_id: orNull(text),
  link_project_id: orNull(text), link_board: orNull(text), link_url: orNull(address),
  kind: oneOf('item', 'label', 'plain', 'decoration'), arrangement: oneOf('desktop', 'phone'), waiting: oneOf(0, 1),
  x: number, y: number, width: size, rotation: number, stack: number, position: number,
  pin_x: orNull(number), pin_y: orNull(number), pin_width: orNull(size), pin_rotation: orNull(number),
  alt: words(2000), name, description_text: words(20_000),
}

/** The columns a row must have, and those it may, at least one of them. */
type Columns = { all: readonly string[]; some: readonly string[] }
const whole = (table: Table): Columns => ({ all: columnsOf(table), some: [] })
const changed = (table: Changeable): Columns => ({ all: NAMED_BY[table], some: CHANGEABLE[table] })
const ADD = { piece: whole('piece'), placement: whole('placement'), gallery_entry: whole('gallery_entry') }
const CHANGE = {
  piece: changed('piece'), placement: changed('placement'), project: changed('project'), gallery_entry: changed('gallery_entry'),
}

function rows(sent: unknown, { all, some }: Columns) {
  // No Board or Gallery comes near this many.
  if (!Array.isArray(sent) || sent.length > 1000) throw refuse()
  return sent.map((one) => {
    const row = fields(one)
    const given = some.filter((column) => row[column] !== undefined)
    if (some.length > 0 && given.length === 0) throw refuse()
    return Object.fromEntries([...all, ...given].map((column) => [column, CHECKS[column]!(row[column])]))
  })
}

/** The rows sent for each of `tables`, or undefined if there are none. */
function rowsByTable(sent: unknown, tables: Record<string, Columns>) {
  const theirs = sent === undefined ? {} : fields(sent)
  const given = Object.entries(tables).filter(([table]) => theirs[table] !== undefined)
  return given.length > 0 ? Object.fromEntries(given.map(([table, columns]) => [table, rows(theirs[table], columns)])) : undefined
}

/** Leaves out whatever Liz has no say in. */
export function editsInput(data: unknown): Edits {
  const sent = fields(data)
  const add = rowsByTable(sent.add, ADD)
  const change = rowsByTable(sent.change, CHANGE)
  if (!add && !change) throw refuse()
  return { ...(add && { add }), ...(change && { change }) } as Edits
}
