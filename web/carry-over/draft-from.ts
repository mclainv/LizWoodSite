import type { DraftRows, Ready } from '../build/draft-rows.ts'

// Turns the old site's records into rows for the Draft. The old records place a
// piece by its top-left corner and give it a box of its own, often out of
// proportion. The Draft places it by its centre and stores only a width.

type Box = { x: number; y: number; width: number; height: number; rotated: number | null }
export type OldPiece = {
  path: string
  route?: string
  defaultPosition: Box & { z: number; pin?: { src: string; initialPos: Box } }
}
export type OldSite = {
  boards: Record<
    string,
    {
      desktop: { draggableImages: OldPiece[]; fixedImages: OldPiece[] }
      /** `picture` is shown instead of `p`, in its own proportions. */
      phone: { nodes: { p: string; x: number; y: number; w: number; r?: number; z?: number; picture?: string }[] }
    }
  >
  /** `gallery` is in the order the old site shows, without the Description. */
  projects: { folder: string; title: string; description: string; gallery: string[] }[]
  /** Every Pin, star and arrow Liz can choose from, used or not. */
  ready: Record<Ready, string[]>
}
/** See words.ts. Pieces are named by their Board and path, in small letters. */
export type OldWords = {
  projects: Record<string, { name: string; description: string }>
  labels: Record<string, string>
  otherLinks: Record<string, string>
  pictures: Record<string, string>
}
export type StoredFile = DraftRows['media'][number]

const HEADER = /(?:^|\/)(?:explore|contact|lw-logo|site-credit)\.png$/
const DECORATION = /^(?:stars|arrows)\//

const clean = (path: string) => path.replace(/^\//, '').toLowerCase()
const slugOf = (name: string) => name.replaceAll("'", '')
const nameOf = (path: string) => clean(path).replace(/^.*\//, '').replace(/\.\w+$/, '')
const round = (value: number, digits = 1) => Number(value.toFixed(digits))

export function draftFrom(old: OldSite, words: OldWords, fileAt: (path: string) => StoredFile): DraftRows {
  const problems: string[] = []
  const rows: DraftRows = { media: [], project: [], gallery_entry: [], forward: [], piece: [], placement: [] }

  const used = new Map<string, StoredFile>()
  const keep = (path: string) => {
    const file = fileAt(path)
    used.set(file.id, file)
    return file
  }
  // By file, so a photo in a Gallery and its copy on a Board share their words.
  const pictures = new Map(Object.entries(words.pictures).map(([path, text]) => [fileAt(path).id, text]))
  const altOf = (path: string) => {
    const alt = pictures.get(fileAt(path).id)
    if (!alt) problems.push(`nothing says what ${clean(path)} shows`)
    return alt ?? ''
  }

  for (const { folder, title, description, gallery } of old.projects) {
    const text = words.projects[folder]
    if (!text) problems.push(`the Project ${folder} has no name`)
    const [category = '', oldSlug = ''] = folder.split('/')
    const slug = slugOf(oldSlug)
    const id = `${category}/${slug}`
    rows.project.push({
      id, category, slug, name: text?.name ?? '',
      title_media_id: keep(title).id, description_media_id: keep(description).id, description_text: text?.description ?? '',
    })
    if (slug !== oldSlug) rows.forward.push({ category, slug: oldSlug, project_id: id })
    gallery.forEach((path, i) => {
      rows.gallery_entry.push({ id: `${id}/${i + 1}`, project_id: id, media_id: keep(path).id, alt: altOf(path), position: i + 1 })
    })
  }

  const linkOf = (address: string | undefined) => {
    const link = { link_project_id: null as string | null, link_board: null as string | null, link_url: null as string | null }
    if (address === undefined) return link
    if (address.startsWith('https://')) return { ...link, link_url: address }
    const [, board = '', project] = address.split('/')
    if (project === undefined) return { ...link, link_board: board }
    const id = `${board}/${slugOf(project)}`
    if (!rows.project.some((p) => p.id === id)) problems.push(`${address} leads to no Project`)
    return { ...link, link_project_id: id }
  }

  /** The same centre and area, in the picture's own proportions. */
  const fit = ({ x, y, width, height }: Omit<Box, 'rotated'>, path: string) => {
    const file = fileAt(path)
    return { x: round(x + width / 2), y: round(y + height / 2), width: round(Math.sqrt((width * height * file.width) / file.height)) }
  }

  const named = new Set<string>()
  const ids = new Set<string>()
  for (const [board, { desktop, phone }] of Object.entries(old.boards)) {
    const place = (
      piece_id: string, arrangement: 'desktop' | 'phone', box: Omit<Box, 'rotated'>, path: string, rotation: number, stack: number,
      media_id: string | null = null,
    ) => rows.placement.push({ piece_id, arrangement, ...fit(box, path), rotation, stack, waiting: 0, media_id })

    const pieces = [
      ...desktop.draggableImages.map((piece) => ({ piece, isItem: true })),
      ...desktop.fixedImages.map((piece) => ({ piece, isItem: false })),
    ].filter(({ piece }) => !HEADER.test(clean(piece.path)))
    // Sorting keeps ties as they are: of two pieces with the same z, the later one was drawn in front.
    const front = pieces.map(({ piece }) => piece).sort((a, b) => a.defaultPosition.z - b.defaultPosition.z)
    const nodes = phone.nodes.filter(({ p }) => !HEADER.test(clean(p))).sort((a, b) => (a.z ?? 0) - (b.z ?? 0))

    for (const { piece, isItem } of pieces) {
      const { path, route, defaultPosition: box } = piece
      const key = `${board} ${clean(path)}`
      named.add(key)
      const label = words.labels[key]
      const isDecoration = DECORATION.test(clean(path))
      const id = freeId(`${board}/${nameOf(path)}`)
      const row = {
        board,
        kind: isItem ? ('item' as const) : isDecoration ? ('decoration' as const) : label ? ('label' as const) : ('plain' as const),
        media_id: keep(path).id,
        alt: isDecoration ? '' : altOf(path),
        ...linkOf(words.otherLinks[key] ?? label ?? route),
        ...pinOf(piece),
      }
      const node = nodes.find(({ p }) => clean(p) === clean(path))
      const onDesktop = isDecoration ? `${id}@desktop` : id
      const onPhone = isDecoration ? `${id}@phone` : id

      rows.piece.push({ id: onDesktop, ...row })
      place(onDesktop, 'desktop', box, path, box.rotated ?? 0, front.indexOf(piece) + 1)
      if (!node) {
        if (!isDecoration) problems.push(`${key} is not on the phone`)
        continue
      }
      if (isDecoration) rows.piece.push({ id: onPhone, ...row })
      const own = node.picture === undefined ? undefined : keep(node.picture)
      const phoneBox = { x: node.x, y: node.y, width: node.w, height: (node.w * (own?.height ?? box.height)) / (own?.width ?? box.width) }
      place(onPhone, 'phone', phoneBox, node.picture ?? path, node.r ?? box.rotated ?? 0, nodes.indexOf(node) + 1, own?.id)
    }
  }

  /** On Fine art, a painting and its Label are both called figure-study. */
  function freeId(name: string) {
    let id = name
    for (let n = 2; ids.has(id); n++) id = `${name}-${n}`
    ids.add(id)
    return id
  }

  function pinOf({ defaultPosition: { pin, width, height } }: OldPiece) {
    if (!pin) return { pin_media_id: null, pin_x: null, pin_y: null, pin_width: null, pin_rotation: null }
    const at = pin.initialPos
    return {
      pin_media_id: keep(pin.src).id,
      pin_x: round((at.x + at.width / 2) / width, 4),
      pin_y: round((at.y + at.height / 2) / height, 4),
      pin_width: fit(at, pin.src).width,
      pin_rotation: at.rotated ?? 0,
    }
  }

  for (const key of [...Object.keys(words.labels), ...Object.keys(words.otherLinks)]) {
    if (!named.has(key)) problems.push(`"${key}" is given a link and is on no Board`)
  }
  if (problems.length > 0) throw new Error(`The old site can't be carried over:\n${problems.join('\n')}`)
  for (const [ready, paths] of Object.entries(old.ready) as [Ready, string[]][]) {
    for (const file of paths.map(fileAt)) used.set(file.id, { ...file, ready })
  }
  rows.media = [...used.values()]
  return rows
}
