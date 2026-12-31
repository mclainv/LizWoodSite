import type { ArrangementName } from '../content/board.ts'
import type { Thing } from './rows.ts'
import type { Draft } from './what-changed.ts'

/** What the Editor's page shows, as its address says: a Board, a Project or a page of its own. */
export type Place = { board?: string; project?: string; page?: 'projects' | 'removed' }

/** A piece to have picked when its Board opens, and perhaps the tool for its words. */
export type FirstPick = { board: string; id: string; in: ArrangementName; tool?: 'words' }

export function placeFrom({ board, project, page }: Record<string, unknown>): Place {
  if (typeof project === 'string') return { project }
  if (page === 'projects' || page === 'removed') return { page }
  return typeof board === 'string' ? { board } : {}
}

/**
 * Where to see a piece, a Gallery entry or a Project: in the first of `drafts`
 * that has it. What was just undone may only be in the one before.
 */
export function placeOf({ kind, id }: Thing, ...drafts: Draft[]): Place | undefined {
  if (kind === 'project') return { project: id }
  for (const draft of drafts) {
    const board = kind === 'piece' && draft.piece.find((one) => one.id === id)?.board
    if (board) return { board }
    const project = kind === 'gallery_entry' && draft.gallery_entry.find((one) => one.id === id)?.project_id
    if (project) return { project }
  }
  return undefined
}
