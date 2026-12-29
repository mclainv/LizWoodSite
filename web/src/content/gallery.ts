// A Project's Gallery as its page draws it.
import type { Picture } from './board.ts'

export type Entry =
  | { kind: 'image'; picture: Picture; alt: string }
  /** `video` is its file in the bucket and the size of its frame. */
  | { kind: 'video'; video: Picture; alt: string }
  /** The Project's Description: its hand-lettered picture, and the same words as text. */
  | { kind: 'description'; picture: Picture; words: string }

/** In the order shown. */
export type Gallery = { path: string; entries: Entry[] }
