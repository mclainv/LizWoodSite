import type { DraftRows } from '../../build/draft-rows.ts'
import type { ArrangementName, Board, Link, Picture, Piece, Spot, SeenMap } from './board.ts'
import type { Entry, Gallery } from './gallery.ts'
import { mediaPath } from './media-path.ts'
import type { FixedPages, Project, Site } from './site.ts'

/**
 * The number of the form below. Raise it whenever that form changes, and turn
 * older copies into the new form when reading them: the newest copy may have
 * been saved long before the code that reads it.
 */
export const COPY_SHAPE = 1

/** The rows of the Draft's tables that a copy holds (migrations/0002_draft.sql). */
export type CopyTables = {
  media: {
    id: string
    file: string
    kind: 'image' | 'video'
    width: number
    height: number
    /** The JSON of a `SeenMap`. Copies saved before 2027 don't say. */
    visible?: string | null
  }[]
  project: {
    id: string
    category: string
    slug: string
    name: string
    title_media_id: string
    description_media_id: string
    description_text: string
  }[]
  gallery_entry: { id: string; project_id: string; media_id: string; alt: string; position: number }[]
  forward: { category: string; slug: string; project_id: string }[]
  piece: {
    id: string
    board: string
    kind: Piece['kind']
    media_id: string
    alt: string
    link_project_id: string | null
    link_board: string | null
    link_url: string | null
    pin_media_id: string | null
    pin_x: number | null
    pin_y: number | null
    pin_width: number | null
    pin_rotation: number | null
  }[]
  placement: {
    piece_id: string
    arrangement: ArrangementName
    x: number
    y: number
    width: number
    rotation: number
    stack: number
    waiting: 0 | 1
    media_id: string | null
  }[]
}

export type PublishedCopy = { shape: number } & CopyTables

/**
 * Turns a published copy into the site the pages show. Throws, naming
 * everything that is wrong, rather than let a build go out with a hole in it.
 */
export function siteFrom(copy: PublishedCopy, fixed: FixedPages): Site {
  if (copy.shape !== COPY_SHAPE) {
    throw new Error(`The published copy has form ${copy.shape}, and this code reads form ${COPY_SHAPE}.`)
  }
  const { site, problems } = read(copy, fixed)
  if (problems.length > 0) throw new Error(`The published copy can't be built:\n- ${problems.join('\n- ')}`)
  return site
}

/**
 * The site as the Draft has it, for the preview: Unfinished Projects too, with
 * holes where something is missing.
 */
export const siteFromDraft = (draft: DraftRows, fixed: FixedPages): Site => read(draft, fixed).site

function read(copy: DraftRows, fixed: FixedPages): { site: Site; problems: string[] } {
  const problems: string[] = []
  const media = new Map(copy.media.map((m) => [m.id, m]))
  const boardPaths = new Map([['home', '/'], ['about', '/about'], ...fixed.categories.map((c) => [c.slug, `/${c.slug}`] as const)])
  const projectPaths = new Map(copy.project.map((p) => [p.id, `/${p.category}/${p.slug}`]))

  /** A picture or a video, with its size. */
  const file = (id: string, user: string): Picture => {
    const found = media.get(id)
    if (!found) problems.push(`${user} uses the file ${id}, which is not in the copy`)
    return { file: found?.file ?? '', width: found?.width ?? 1, height: found?.height ?? 1 }
  }
  const picture = (id: string, user: string): Picture => {
    const found = media.get(id)
    if (found && found.kind !== 'image') problems.push(`${user} uses ${found.file}, which is not a picture`)
    return file(id, user)
  }
  /** As a Board needs it, where a press on a see-through part goes to what is underneath. */
  const pictureOnBoard = (id: string, user: string): Picture => {
    const map = media.get(id)?.visible
    return { ...picture(id, user), ...(map && { seen: JSON.parse(map) as SeenMap }) }
  }

  const galleryRows = (projectId: string) =>
    copy.gallery_entry.filter((e) => e.project_id === projectId).sort((a, b) => a.position - b.position)

  const projectPage = (row: DraftRows['project'][number]): Project => {
    const gallery = galleryRows(row.id)
    if (gallery.length === 0) problems.push(`Project ${row.id} has nothing in its Gallery`)
    if (row.title_media_id === null) problems.push(`Project ${row.id} has no title picture`)
    const firstImage = gallery.find((e) => media.get(e.media_id)?.kind === 'image')?.media_id ?? row.title_media_id
    return {
      slug: row.slug,
      title: row.name,
      description: opening(row.description_text),
      image: firstImage === null ? '' : mediaPath(picture(firstImage, `Project ${row.id}`).file),
      titlePicture: row.title_media_id === null ? null : picture(row.title_media_id, `Project ${row.id}`),
    }
  }

  /** What a Project's page shows: the Gallery, with the Description always second. */
  const galleryOf = (row: DraftRows['project'][number]): Gallery => {
    const user = `Project ${row.id}`
    const entries = galleryRows(row.id).map(
      ({ media_id, alt }): Entry =>
        media.get(media_id)?.kind === 'video'
          ? { kind: 'video', video: file(media_id, user), alt }
          : { kind: 'image', picture: picture(media_id, user), alt },
    )
    const words = row.description_text.trim()
    if (row.description_media_id === null) problems.push(`${user} has no Description picture`)
    else entries.splice(1, 0, { kind: 'description', picture: picture(row.description_media_id, user), words })
    return { path: projectPaths.get(row.id)!, entries }
  }

  const linkOf = (row: CopyTables['piece'][number]): Link | null => {
    if (row.link_url !== null) return { to: 'outside', url: row.link_url }
    const target = row.link_project_id ?? row.link_board
    if (target === null) return null
    const path = row.link_project_id === null ? boardPaths.get(target) : projectPaths.get(target)
    if (!path) problems.push(`${row.id} opens ${target}, which is not on the site`)
    return { to: 'page', path: path ?? '/' }
  }

  const spots = new Map<string, Piece['spots']>()
  for (const row of copy.placement) {
    const { x, y, width, rotation, stack } = row
    const spot: Spot = { x, y, width, rotation, stack }
    if (row.media_id !== null) spot.picture = pictureOnBoard(row.media_id, row.piece_id)
    spots.set(row.piece_id, { ...spots.get(row.piece_id), [row.arrangement]: spot })
  }

  const pieceFrom = (row: CopyTables['piece'][number]): Piece => {
    const placed = spots.get(row.id) ?? {}
    const count = Object.keys(placed).length
    if (row.kind === 'decoration' ? count !== 1 : count !== 2) {
      problems.push(`${row.id} is on ${count} Arrangement(s), and a ${row.kind} belongs on ${row.kind === 'decoration' ? 1 : 2}`)
    }
    const base = { id: row.id, picture: pictureOnBoard(row.media_id, row.id), alt: row.alt, link: linkOf(row), spots: placed }
    if (row.kind !== 'item') return { ...base, kind: row.kind, pin: null }
    // The table insists that an Item has all of its Pin.
    const pin = {
      picture: picture(row.pin_media_id!, `${row.id}'s Pin`),
      x: row.pin_x!,
      y: row.pin_y!,
      width: row.pin_width!,
      rotation: row.pin_rotation!,
    }
    return { ...base, kind: 'item', pin }
  }

  for (const { id, category } of copy.project) {
    if (!fixed.categories.some((c) => c.slug === category)) problems.push(`Project ${id} is in ${category}, which is not a Category`)
  }
  for (const { id, board } of copy.piece) {
    if (!boardPaths.has(board)) problems.push(`${id} is on ${board}, which is not a Board`)
  }

  const site: Site = {
    ...fixed,
    categories: fixed.categories.map((category) => ({
      ...category,
      projects: copy.project
        .filter((p) => p.category === category.slug)
        .map(projectPage)
        .sort((a, b) => a.title.localeCompare(b.title, 'en')),
    })),
    boards: [...boardPaths].map(([board, path]): Board => ({
      path,
      pieces: copy.piece.filter((p) => p.board === board).map(pieceFrom),
    })),
    galleries: copy.project.map(galleryOf),
    // An address a Project holds now wins over a forward left behind there: after
    // a move back, the forward would lead to itself.
    forwards: copy.forward
      .map((f) => ({ from: `/${f.category}/${f.slug}`, to: projectPaths.get(f.project_id) ?? '' }))
      .filter(({ from, to }) => to !== '' && ![...projectPaths.values()].includes(from)),
  }
  return { site, problems }
}

/** The start of a text, cut between words: link previews show about this much. */
function opening(text: string): string {
  const words = text.trim().replace(/\s+/g, ' ')
  if (words.length <= 200) return words
  return `${words.slice(0, 200).replace(/\s+\S*$/, '').replace(/[,;:.–-]+$/, '')}…`
}
