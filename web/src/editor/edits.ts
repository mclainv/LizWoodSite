import type { DraftRows } from '../../build/draft-rows.ts'

// What the Editor sends to be saved: rows of the Draft's tables, whole when they
// are new, and otherwise only the columns that change. Two people can then work
// on one piece, and the last change wins only for what was changed.

/** The columns of each table that Liz can change in a row already there. */
export const CHANGEABLE = {
  piece: ['alt', 'link_project_id', 'link_board', 'link_url', 'pin_media_id', 'pin_x', 'pin_y', 'pin_width', 'pin_rotation'],
  placement: ['x', 'y', 'width', 'rotation', 'stack', 'waiting'],
  project: ['name', 'title_media_id', 'description_media_id', 'description_text'],
  gallery_entry: ['alt', 'position'],
} as const satisfies { [T in keyof DraftRows]?: readonly (keyof DraftRows[T][number])[] }

export type Changeable = keyof typeof CHANGEABLE

/** What names a row of each table. */
export const NAMED_BY = {
  piece: ['id'],
  placement: ['piece_id', 'arrangement'],
  project: ['id'],
  gallery_entry: ['id'],
} as const satisfies { [T in Changeable]: readonly (keyof DraftRows[T][number])[] }

/** Whether a text is only spaces and line ends, as the `finished_project` view has it. */
export const isBlank = (text: string) => /^[ \t\n\r]*$/.test(text)

type Name<T extends Changeable> = Pick<DraftRows[T][number], (typeof NAMED_BY)[T][number] & keyof DraftRows[T][number]>
export type Change<T extends Changeable> = Name<T> &
  Partial<Pick<DraftRows[T][number], (typeof CHANGEABLE)[T][number] & keyof DraftRows[T][number]>>

export type Edits = {
  /** New rows. A piece comes with its placements: a Decoration with one, anything else with both. */
  add?: Partial<Pick<DraftRows, 'piece' | 'placement' | 'gallery_entry'>>
  change?: { [T in Changeable]?: Change<T>[] }
}
