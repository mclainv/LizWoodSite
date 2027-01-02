import { expect, test } from 'vitest'
import { draft } from '../../test-site/draft.ts'
import { fixedPages } from '../../test-site/fixed-pages.ts'
import { siteFrom, siteFromDraft, type CopyTables, type PublishedCopy } from './published-copy.ts'

const image = (id: string, file = `${id}.png`) => ({ id, file, kind: 'image' as const, width: 90, height: 60 })
const project = (id: string, change: Partial<CopyTables['project'][number]> = {}) => ({
  id, category: 'puppets', slug: id, name: id, title_media_id: 'title', description_media_id: 'words', description_text: 'Words.', ...change,
})
const entry = (project_id: string, media_id: string, position: number) => ({ id: `${project_id}-${media_id}`, project_id, media_id, alt: '', position })
const piece = (id: string, change: Partial<CopyTables['piece'][number]> = {}): CopyTables['piece'][number] => ({
  id, board: 'home', kind: 'label', media_id: 'moth', alt: 'Moths', link_project_id: null, link_board: null, link_url: null,
  pin_media_id: null, pin_x: null, pin_y: null, pin_width: null, pin_rotation: null, ...change,
})
const place = (piece_id: string, arrangement: 'desktop' | 'phone', media_id: string | null = null) => ({
  piece_id, arrangement, x: 10, y: 20, width: 30, rotation: 4, stack: 5, waiting: 0 as const, media_id,
})
const both = (id: string) => [place(id, 'desktop'), place(id, 'phone')]

/** A copy with one Project, changed as each test needs. */
const siteWith = (change: Partial<PublishedCopy> = {}) =>
  siteFrom(
    {
      shape: 1,
      media: [image('title'), image('words'), image('moth', "puppets/night's moth.PNG"), image('pin'), { ...image('film', 'film.mp4'), kind: 'video' }],
      project: [project('moths')],
      gallery_entry: [entry('moths', 'moth', 1)],
      forward: [],
      piece: [],
      placement: [],
      ...change,
    },
    fixedPages,
  )
const puppets = (site: ReturnType<typeof siteWith>) => site.categories[0]!.projects
const pieces = (site: ReturnType<typeof siteWith>, path = '/') => site.boards.find((b) => b.path === path)!.pieces
const gallery = (site: ReturnType<typeof siteWith>, path = '/puppets/moths') => site.galleries.find((g) => g.path === path)!.entries
const size = { width: 90, height: 60 }

test('every Board exists, even with nothing on it', () => {
  expect(siteWith().boards).toEqual([
    { path: '/', pieces: [] },
    { path: '/about', pieces: [] },
    { path: '/puppets', pieces: [] },
  ])
})

test('Projects are in alphabetical order by name', () => {
  const site = siteWith({
    project: [project('b', { name: 'boats' }), project('a', { name: 'Zebra' }), project('c', { name: 'Ants' })],
    gallery_entry: ['a', 'b', 'c'].map((id) => entry(id, 'moth', 1)),
  })
  expect(puppets(site).map((p) => p.title)).toEqual(['Ants', 'boats', 'Zebra'])
})

test('a Project is listed by its hand-lettered title', () => {
  expect(puppets(siteWith())[0]!.titlePicture).toEqual({ file: 'title.png', ...size })
})

test('a Gallery is in the order Liz gave it, with the Description second', () => {
  const site = siteWith({
    gallery_entry: [{ ...entry('moths', 'pin', 3), alt: 'Last' }, { ...entry('moths', 'moth', 1), alt: 'First' }, entry('moths', 'title', 2)],
  })
  expect(gallery(site)).toEqual([
    { kind: 'image', alt: 'First', picture: { file: "puppets/night's moth.PNG", ...size } },
    { kind: 'description', words: 'Words.', picture: { file: 'words.png', ...size } },
    { kind: 'image', alt: '', picture: { file: 'title.png', ...size } },
    { kind: 'image', alt: 'Last', picture: { file: 'pin.png', ...size } },
  ])
})

test('the Description is second after a video too, and after a Gallery of one', () => {
  const site = siteWith({ gallery_entry: [{ ...entry('moths', 'film', 1), alt: 'Moths flying' }] })
  expect(gallery(site)).toEqual([
    { kind: 'video', alt: 'Moths flying', video: { file: 'film.mp4', ...size } },
    expect.objectContaining({ kind: 'description' }),
  ])
})

test('the words of a Description are kept whole for screen readers', () => {
  const words = `${'moth '.repeat(60)}lanterns`
  const site = siteWith({ project: [project('moths', { description_text: ` ${words}\n` })] })
  expect(gallery(site)[1]).toMatchObject({ words })
})

test('a Project is previewed by the first picture in its Gallery, passing over a video', () => {
  const site = siteWith({ gallery_entry: [entry('moths', 'words', 3), entry('moths', 'moth', 2.5), entry('moths', 'film', 1)] })
  expect(puppets(site)[0]!.image).toBe("/media/puppets/night's%20moth.PNG")
})

test('a Project with only a video is previewed by its title picture', () => {
  expect(puppets(siteWith({ gallery_entry: [entry('moths', 'film', 1)] }))[0]!.image).toBe('/media/title.png')
})

test('a long Description is cut between words for link previews', () => {
  const words = `${'moth '.repeat(39)}lanterns, and more`
  const { description } = puppets(siteWith({ project: [project('moths', { description_text: `  ${words}\n` })] }))[0]!
  expect(description).toBe(`${'moth '.repeat(39).trim()}…`)
})

test('an Item carries its Pin, its place in each Arrangement and its own phone picture', () => {
  const pin = { pin_media_id: 'pin', pin_x: 0.5, pin_y: -0.1, pin_width: 40, pin_rotation: 3 }
  const site = siteWith({
    piece: [piece('p', { kind: 'item', link_project_id: 'moths', ...pin })],
    placement: [place('p', 'desktop'), place('p', 'phone', 'words')],
  })
  const spot = { x: 10, y: 20, width: 30, rotation: 4, stack: 5 }
  expect(pieces(site)).toEqual([
    {
      id: 'p',
      kind: 'item',
      alt: 'Moths',
      picture: { file: "puppets/night's moth.PNG", width: 90, height: 60 },
      link: { to: 'page', path: '/puppets/moths' },
      pin: { picture: { file: 'pin.png', width: 90, height: 60 }, x: 0.5, y: -0.1, width: 40, rotation: 3 },
      spots: { desktop: spot, phone: { ...spot, picture: { file: 'words.png', width: 90, height: 60 } } },
    },
  ])
})

test('a picture on a Board says where it can be seen, if parts of it are see-through', () => {
  const map = { w: 2, h: 1, cells: 'gA==' }
  const site = siteWith({
    media: [image('title'), image('words'), { ...image('moth'), visible: JSON.stringify(map) }, { ...image('pin'), visible: null }],
    piece: [piece('p'), piece('q', { media_id: 'pin' })],
    placement: [...both('p'), place('q', 'desktop'), place('q', 'phone', 'moth')],
  })
  const [p, q] = pieces(site)
  expect(p!.picture).toEqual({ file: 'moth.png', ...size, seen: map })
  expect(q!.picture).toEqual({ file: 'pin.png', ...size })
  expect(q!.spots.phone!.picture).toEqual({ file: 'moth.png', ...size, seen: map })
  // Nothing on a Project's page is touched through, so its visitors don't download it.
  expect(gallery(site)[0]).toEqual({ kind: 'image', alt: '', picture: { file: 'moth.png', ...size } })
})

test.each([
  [{ link_board: 'about' }, { to: 'page', path: '/about' }],
  [{ link_board: 'home' }, { to: 'page', path: '/' }],
  [{ link_board: 'puppets' }, { to: 'page', path: '/puppets' }],
  [{ link_url: 'https://example.com/' }, { to: 'outside', url: 'https://example.com/' }],
  [{}, null],
])('a piece with %o opens the right thing', (link, opens) => {
  expect(pieces(siteWith({ piece: [piece('p', link)], placement: both('p') }))[0]!.link).toEqual(opens)
})

test('an old address leads to wherever the Project is now', () => {
  const site = siteWith({ forward: [{ category: 'music', slug: 'old-moths', project_id: 'moths' }] })
  expect(site.forwards).toEqual([{ from: '/music/old-moths', to: '/puppets/moths' }])
})

test('a forward gives way to a Project that is at its address again', () => {
  expect(siteWith({ forward: [{ category: 'puppets', slug: 'moths', project_id: 'moths' }] }).forwards).toEqual([])
})

test.each<[string, Partial<PublishedCopy>, RegExp]>([
  ['a form this code does not know', { shape: 99 }, /form 99/],
  ['a Label on one Arrangement', { piece: [piece('p')], placement: [place('p', 'desktop')] }, /p is on 1 Arrangement/],
  ['a star on both', { piece: [piece('p', { kind: 'decoration' })], placement: both('p') }, /p is on 2 Arrangement/],
  ['a missing file', { piece: [piece('p', { media_id: 'gone' })], placement: both('p') }, /p uses the file gone/],
  ['a video pinned to a Board', { piece: [piece('p', { media_id: 'film' })], placement: both('p') }, /film\.mp4, which is not a picture/],
  ['a link to a Project that is not there', { piece: [piece('p', { link_project_id: 'x' })], placement: both('p') }, /p opens x/],
  ['a Board that does not exist', { piece: [piece('p', { board: 'attic' })], placement: both('p') }, /p is on attic/],
  ['a Project in no Category', { project: [project('moths', { category: 'attic' })] }, /moths is in attic/],
  ['an empty Gallery', { gallery_entry: [] }, /moths has nothing in its Gallery/],
  ['a Gallery file that is missing', { gallery_entry: [entry('moths', 'gone', 1)] }, /moths uses the file gone/],
  ['a video as a title', { project: [project('moths', { title_media_id: 'film' })] }, /film\.mp4, which is not a picture/],
  ['a video as a Description', { project: [project('moths', { description_media_id: 'film' })] }, /film\.mp4, which is not a picture/],
])('%s stops the build', (_, change, reason) => {
  expect(() => siteWith(change)).toThrow(reason)
})

test('the preview shows an Unfinished Project and what opens it, without what it still lacks', () => {
  const site = siteFromDraft(draft, fixedPages)
  expect(site.categories[0]!.projects.map((p) => [p.title, p.titlePicture?.file])).toEqual([
    ['Glass Harbor', undefined],
    ['Moth Parade', 'puppets/label-moth-parade.png'],
    ["Night's Garden", "puppets/label-night's-garden.png"],
    ['Paper Boats', 'puppets/label-paper-boats.png'],
  ])
  expect(gallery(site, '/puppets/glass-harbor').map(({ kind }) => kind)).toEqual(['image'])
  expect(pieces(site, '/puppets').find(({ id }) => id === 'puppets-harbor')!.link).toEqual({ to: 'page', path: '/puppets/glass-harbor' })
})

test('the preview shows even a Project with nothing in it', () => {
  const site = siteFromDraft({ ...draft, gallery_entry: [] }, fixedPages)
  expect(gallery(site, '/puppets/glass-harbor')).toEqual([])
})
