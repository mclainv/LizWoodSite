import type { DraftRows } from '../../build/draft-rows.ts'
import type { ArrangementName } from '../content/board.ts'
import type { CopyTables, PublishedCopy } from '../content/published-copy.ts'
import { isBlank } from './edits.ts'

// What publishing the Draft would change, worked out in the browser from the
// Draft and the live copy. It answers with data: sentences.ts words it.

/** The Draft as the server sends it: a copy's form, but with Unfinished Projects and what opens them. */
export type Draft = { shape: number } & DraftRows

type Piece = CopyTables['piece'][number]
type Placement = CopyTables['placement'][number]
type Project = Draft['project'][number]

export type BoardChange = {
  board: string
  /** How many pieces moved, and in which Arrangement. */
  moved: { count: number; on: ArrangementName | 'both' }
  changed: number
  added: number
  removed: number
}

export type ProjectChange = {
  id: string
  name: string
  what: ('new' | 'removed' | 'renamed' | 'address' | 'title' | 'gallery' | 'description')[]
  /** Its address in the Draft, or for a removed one in the live copy. */
  address: string
  /** Its name on the live site, if that is different. */
  was: string | null
}

export type Lack = 'title' | 'description picture' | 'description words' | 'gallery'

export type Problem = {
  /** The piece's id and screen reader text, or the Project's name. */
  who: { piece: string; alt: string; board: string } | { project: string }
  what: 'missing' | 'decoration' | 'board' | 'link' | 'video' | 'category'
}

/** Enough of a piece to name it, and to find it on its Board. */
export type Which = Pick<Piece, 'id' | 'kind' | 'alt'>

export type Changes = {
  boards: BoardChange[]
  projects: ProjectChange[]
  warnings: {
    waiting: { board: string; arrangement: ArrangementName; pieces: Which[] }[]
    unfinished: { id: string; name: string; lacks: Lack[] }[]
    /** Pictures with no text for screen readers, on a Board or in the Gallery of the Project with this id. */
    noText: ({ board: string; pieces: Which[] } | { project: string; name: string; count: number })[]
  }
  /** What would stop `saveCopy` (src/server/save-copy.ts), which only the developer can fix. */
  problems: Problem[]
}

export function whatChanged(draft: Draft, live: PublishedCopy | null, categories: { slug: string }[]): Changes {
  const boards = ['home', ...categories.map((c) => c.slug), 'about']
  const sent = publishable(draft)
  const inOrder = (a: string, b: string) => boards.indexOf(a) - boards.indexOf(b)
  return {
    boards: boardChanges(sent, live ?? EMPTY).sort((a, b) => inOrder(a.board, b.board)),
    projects: projectChanges(sent, live).sort(byName),
    warnings: warnings(draft, sent, inOrder),
    problems: problems(sent, categories.map((c) => c.slug)),
  }
}

const EMPTY: PublishedCopy = { shape: 0, media: [], project: [], gallery_entry: [], forward: [], piece: [], placement: [] }

/** What it needs before it can be published: the same rules as the `finished_project` view. */
export function lacking(project: Project, gallery: Draft['gallery_entry']): Lack[] {
  const lacks: Lack[] = []
  if (project.title_media_id === null) lacks.push('title')
  if (project.description_media_id === null) lacks.push('description picture')
  if (isBlank(project.description_text)) lacks.push('description words')
  if (!gallery.some((entry) => entry.project_id === project.id)) lacks.push('gallery')
  return lacks
}

/** The part of the Draft a publish would send out. */
export function publishable(draft: Draft): PublishedCopy {
  const project = draft.project.filter((p) => lacking(p, draft.gallery_entry).length === 0) as PublishedCopy['project']
  const finished = new Set(project.map((p) => p.id))
  const piece = draft.piece.filter((p) => p.link_project_id === null || finished.has(p.link_project_id))
  const pieces = new Set(piece.map((p) => p.id))
  return {
    ...draft,
    project,
    gallery_entry: draft.gallery_entry.filter((e) => finished.has(e.project_id)),
    forward: draft.forward.filter((f) => finished.has(f.project_id)),
    piece,
    placement: draft.placement.filter((p) => pieces.has(p.piece_id)),
  }
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en')
const byId = <Row extends { id: string }>(rows: Row[]) => new Map(rows.map((row) => [row.id, row]))
const spotsOf = (copy: PublishedCopy) => new Map(copy.placement.map((p) => [`${p.piece_id} ${p.arrangement}`, p]))
const differ = <Row>(a: Row, b: Row, fields: (keyof Row)[]) => fields.some((field) => a[field] !== b[field])

const LOOKS: (keyof Piece)[] = [
  'kind', 'media_id', 'alt', 'link_project_id', 'link_board', 'link_url',
  'pin_media_id', 'pin_x', 'pin_y', 'pin_width', 'pin_rotation',
]
const SPOT: (keyof Placement)[] = ['x', 'y', 'width', 'rotation', 'stack', 'waiting']

function boardChanges(sent: PublishedCopy, live: PublishedCopy): BoardChange[] {
  const before = byId(live.piece)
  const after = byId(sent.piece)
  const [oldSpots, newSpots] = [spotsOf(live), spotsOf(sent)]
  const boards = new Map<string, Omit<BoardChange, 'moved'> & { moved: Set<string>; on: Set<ArrangementName> }>()
  const of = (board: string) => {
    const found = boards.get(board) ?? { board, moved: new Set(), on: new Set(), changed: 0, added: 0, removed: 0 }
    boards.set(board, found)
    return found
  }

  for (const piece of live.piece) {
    if (after.get(piece.id)?.board !== piece.board) of(piece.board).removed++
  }
  for (const piece of sent.piece) {
    const old = before.get(piece.id)
    if (old?.board !== piece.board) {
      of(piece.board).added++
      continue
    }
    let changed = differ(old, piece, LOOKS)
    for (const arrangement of ['desktop', 'phone'] as const) {
      const key = `${piece.id} ${arrangement}`
      const [was, is] = [oldSpots.get(key), newSpots.get(key)]
      if (!was && !is) continue
      if (!was || !is || differ(was, is, SPOT)) {
        of(piece.board).moved.add(piece.id)
        of(piece.board).on.add(arrangement)
      }
      changed ||= was?.media_id !== is?.media_id
    }
    if (changed) of(piece.board).changed++
  }

  return [...boards.values()].map(({ moved, on, ...counts }) => ({
    ...counts,
    moved: { count: moved.size, on: on.size === 1 ? [...on][0]! : 'both' },
  }))
}

export function projectChanges(sent: PublishedCopy, copy: PublishedCopy | null): ProjectChange[] {
  const live = copy ?? EMPTY
  const before = byId(live.project)
  const after = byId(sent.project)
  const address = (p: CopyTables['project'][number]) => `/${p.category}/${p.slug}`
  // In the order shown, so that positions renumbered in the same order are no change.
  const gallery = (copy: PublishedCopy, id: string) =>
    JSON.stringify(
      copy.gallery_entry
        .filter((e) => e.project_id === id)
        .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
        .map((e) => [e.id, e.media_id, e.alt]),
    )

  const removed = live.project
    .filter((p) => !after.has(p.id))
    .map((p): ProjectChange => ({ id: p.id, name: p.name, what: ['removed'], address: address(p), was: null }))
  const others = sent.project.flatMap((project): ProjectChange[] => {
    const old = before.get(project.id)
    const at = { id: project.id, name: project.name, address: address(project) }
    if (!old) return [{ ...at, what: ['new'], was: null }]
    const what: ProjectChange['what'] = []
    if (old.name !== project.name) what.push('renamed')
    if (address(old) !== address(project)) what.push('address')
    if (old.title_media_id !== project.title_media_id) what.push('title')
    if (gallery(live, project.id) !== gallery(sent, project.id)) what.push('gallery')
    if (differ(old, project, ['description_media_id', 'description_text'])) what.push('description')
    return what.length ? [{ ...at, what, was: old.name === project.name ? null : old.name }] : []
  })
  return [...removed, ...others]
}

/** The rows of each key together, by the first of each. */
function together<Row>(rows: Row[], key: (row: Row) => string): [Row, ...Row[]][] {
  const found = new Map<string, [Row, ...Row[]]>()
  for (const row of rows) {
    const its = found.get(key(row))
    if (its) its.push(row)
    else found.set(key(row), [row])
  }
  return [...found.values()]
}

const which = ({ id, kind, alt }: Piece): Which => ({ id, kind, alt })

function warnings(draft: Draft, sent: PublishedCopy, inOrder: (a: string, b: string) => number): Changes['warnings'] {
  const pieces = byId(sent.piece)
  const waiting = sent.placement
    .filter((p) => p.waiting === 1)
    .map(({ piece_id, arrangement }) => ({ piece: pieces.get(piece_id)!, arrangement }))
  const projects = byId(sent.project)
  return {
    waiting: together(waiting, ({ piece, arrangement }) => `${piece.board} ${arrangement}`)
      .map((its) => ({ board: its[0].piece.board, arrangement: its[0].arrangement, pieces: its.map(({ piece }) => which(piece)) }))
      .sort((a, b) => inOrder(a.board, b.board)),
    unfinished: draft.project
      .map((p) => ({ id: p.id, name: p.name, lacks: lacking(p, draft.gallery_entry) }))
      .filter((p) => p.lacks.length > 0)
      .sort(byName),
    noText: [
      ...together(
        sent.piece.filter((p) => p.kind !== 'decoration' && p.alt.trim() === ''),
        (p) => p.board,
      )
        .map((its) => ({ board: its[0].board, pieces: its.map(which) }))
        .sort((a, b) => inOrder(a.board, b.board)),
      ...together(
        sent.gallery_entry.filter((e) => e.alt.trim() === ''),
        (e) => e.project_id,
      ).map(({ 0: { project_id }, length }) => ({ project: project_id, name: projects.get(project_id)!.name, count: length })),
    ],
  }
}

// The same checks as PROBLEMS in src/server/save-copy.ts.
function problems(sent: PublishedCopy, categories: string[]): Problem[] {
  const boards = new Set(['home', 'about', ...categories])
  const videos = new Set(sent.media.filter((m) => m.kind === 'video').map((m) => m.id))
  const isVideo = (id: string | null) => id !== null && videos.has(id)

  const pieceProblem = (piece: Piece): Problem['what'] | undefined => {
    const spots = sent.placement.filter((p) => p.piece_id === piece.id)
    if (spots.length < (piece.kind === 'decoration' ? 1 : 2)) return 'missing'
    if (piece.kind === 'decoration' && spots.length > 1) return 'decoration'
    if (!boards.has(piece.board)) return 'board'
    if (piece.link_board !== null && !boards.has(piece.link_board)) return 'link'
    if ([piece.media_id, piece.pin_media_id, ...spots.map((s) => s.media_id)].some(isVideo)) return 'video'
  }
  const projectProblem = (p: CopyTables['project'][number]): Problem['what'] | undefined => {
    if (!categories.includes(p.category)) return 'category'
    if (isVideo(p.title_media_id) || isVideo(p.description_media_id)) return 'video'
  }

  return [
    ...sent.piece.flatMap((piece): Problem[] => {
      const what = pieceProblem(piece)
      return what ? [{ who: { piece: piece.id, alt: piece.alt, board: piece.board }, what }] : []
    }),
    ...sent.project.flatMap((p): Problem[] => {
      const what = projectProblem(p)
      return what ? [{ who: { project: p.name }, what }] : []
    }),
  ]
}
