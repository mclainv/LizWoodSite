import type { Draft } from './what-changed.ts'

/** What the Editor's page shows, as its address says: a Board, a Project or a page of its own. */
export type Place = { board?: string; project?: string; page?: 'projects' | 'publish' | 'removed' }

export function placeFrom({ board, project, page }: Record<string, unknown>): Place {
  if (typeof project === 'string') return { project }
  if (page === 'projects' || page === 'publish' || page === 'removed') return { page }
  return typeof board === 'string' ? { board } : {}
}

/**
 * Where to see the piece, Gallery entry or Project with this id: in the first of
 * `drafts` that has it. What was just undone may only be in the one before.
 */
export function placeOf(id: string, ...drafts: Draft[]): Place | undefined {
  for (const { piece, project, gallery_entry } of drafts) {
    const board = piece.find((one) => one.id === id)?.board
    if (board) return { board }
    const its = project.find((one) => one.id === id)?.id ?? gallery_entry.find((one) => one.id === id)?.project_id
    if (its) return { project: its }
  }
  return undefined
}
