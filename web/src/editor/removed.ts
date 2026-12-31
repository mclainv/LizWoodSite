import type { EditorData } from '../server/editor-data.ts'
import type { Removal } from '../server/removal.ts'
import { KINDS, nameOf } from './desk.ts'
import { faceOf } from './projects.ts'
import type { Draft } from './what-changed.ts'

// What the page of Recently removed says of each thing.

type Told = {
  name: string
  what: string
  when: string
  /** The picture to know it by, or its video. */
  face: Draft['media'][number] | undefined
  /** What has to happen before it can be put back. */
  first: string | undefined
}

const DAY = 24 * 60 * 60 * 1000

export function tellOf(
  { kind, off_site_at, rows }: Removal,
  { draft, live, removed }: Pick<EditorData, 'draft' | 'live' | 'removed'>,
  boards: { slug: string; title: string }[],
  now: Date,
): Told {
  const title = (board: string) => boards.find(({ slug }) => slug === board)?.title ?? board
  const file = (id: string) => rows.media?.find((one) => one.id === id)
  const { id } = rows[kind]![0]!
  const when = off_site_at !== null
    ? goneOn(off_site_at, now)
    : live?.site[kind].some((one) => one.id === id) ? 'Still on the live site until you publish' : 'Not on the live site'

  if (kind === 'project') {
    const project = rows.project![0]!
    const opening = rows.piece?.length ? `, with ${rows.piece.length} on the Boards` : ''
    return {
      name: project.name,
      what: `Project in ${title(project.category)}${opening}`,
      when,
      face: faceOf({ gallery_entry: [], media: [], ...rows }, project),
      first: undefined,
    }
  }

  const needed = rows.gallery_entry?.[0]?.project_id ?? rows.piece?.[0]?.link_project_id
  const there = draft.project.find((project) => project.id === needed)
  const gone = removed.flatMap((one) => one.rows.project ?? []).find((project) => project.id === needed)
  const first = !needed || there ? undefined : gone ? `Put back ${gone.name} first` : 'Its Project is gone for good'
  if (kind === 'piece') {
    const piece = rows.piece![0]!
    const name = nameOf(piece)
    const board = title(piece.board)
    return { name, what: name === piece.alt.trim() ? `${KINDS[piece.kind]} on ${board}` : `On ${board}`, when, face: file(piece.media_id), first }
  }
  const entry = rows.gallery_entry![0]!
  const face = file(entry.media_id)
  const name = entry.alt.trim() || `${face?.kind === 'video' ? 'Video' : 'Picture'} without a description`
  const project = there ?? gone
  return { name, what: project ? `In the Gallery of ${project.name}` : 'From a Gallery', when, face, first }
}

/** `off_site_at` is as the database writes it: UTC. */
function goneOn(off_site_at: string, now: Date): string {
  const day = new Date(Date.parse(`${off_site_at.replace(' ', 'T')}Z`) + 30 * DAY)
  return `Deleted for good ${day <= now ? 'today' : `on ${day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`}`
}
