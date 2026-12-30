import { expect, test } from 'vitest'
import { draftFrom, type OldPiece, type OldSite, type OldWords, type StoredFile } from './draft-from.ts'

const file = (id: string, width: number, height: number, more: Partial<StoredFile> = {}): StoredFile => ({
  id, file: `${id}.png`, kind: 'image', width, height, visible: null, ...more,
})
const files: Record<string, StoredFile> = {
  'home/photo.png': file('photo', 200, 100),
  'projects/music/moths/1photo.png': file('photo', 200, 100),
  'tapes/pin.png': file('pin', 50, 50),
  'tapes/clip.png': file('clip', 20, 60),
  'assets/music.png': file('music', 300, 100),
  'home/sign.png': file('sign', 10, 10),
  'lettering/photo.png': file('narrow', 100, 200),
  'stars/star.png': file('star', 20, 20),
  'sidebar/music/moths.png': file('title', 90, 30),
  'projects/music/moths/words.png': file('words', 900, 100),
  'projects/music/moths/film.mp4': file('film', 1920, 1080, { kind: 'video', file: 'film.mp4' }),
}
const fileAt = (path: string) => files[path.replace(/^\//, '').toLowerCase()]!

const at = (x: number, y: number, width: number, height: number, z: number, rotated: number | null = 0) => ({ x, y, width, height, z, rotated })
const photo: OldPiece = {
  path: '/home/Photo.png',
  route: "/music/moth's",
  defaultPosition: {
    ...at(100, 50, 160, 80, 30, -4),
    pin: { src: '/tapes/pin.png', initialPos: { x: 60, y: -10, width: 40, height: 10, rotated: 15 } },
  },
}
const label: OldPiece = { path: 'assets/MUSIC.png', defaultPosition: at(0, 0, 200, 50, 30) }
const star: OldPiece = { path: '/stars/star.png', defaultPosition: at(10, 10, 20, 20, 21, null) }

const old = (desktop: Partial<OldSite['boards'][string]['desktop']> = {}, phone: OldSite['boards'][string]['phone']['nodes'] = []): OldSite => ({
  boards: {
    home: {
      desktop: { draggableImages: [photo], fixedImages: [label, star], ...desktop },
      phone: { nodes: [{ p: '/home/Photo.png', x: 20, y: 200, w: 80, z: 2 }, { p: 'assets/MUSIC.png', x: 0, y: 0, w: 100, r: 7, z: 1 }, ...phone] },
    },
  },
  projects: [
    {
      folder: "music/moth's",
      title: 'sidebar/music/moths.png',
      description: 'projects/music/moths/words.png',
      gallery: ['projects/music/moths/film.mp4', 'projects/music/moths/1photo.png'],
    },
  ],
  ready: { pin: ['tapes/pin.png', 'tapes/clip.png'], star: ['stars/star.png'], arrow: [] },
})
const words: OldWords = {
  projects: { "music/moth's": { name: 'Moth’s', description: 'About moths.' } },
  labels: { 'home assets/music.png': '/music' },
  otherLinks: {},
  pictures: { 'home/photo.png': 'A moth', 'assets/music.png': 'Music', 'projects/music/moths/film.mp4': 'Moths flying' },
}
const placed = (rows: ReturnType<typeof draftFrom>, id: string, arrangement = 'desktop') =>
  rows.placement.find((p) => p.piece_id === id && p.arrangement === arrangement)

test('a stretched piece gets its own proportions back, keeping its centre and area', () => {
  // The Label was 200 by 50, area 10,000, centre 100, 25. Its file is 3 to 1: √(10,000 × 3) = 173.2 wide.
  expect(placed(draftFrom(old(), words, fileAt), 'home/music')).toMatchObject({ x: 100, y: 25, width: 173.2, rotation: 0 })
})

test('an Item keeps its Pin as a fraction of the picture', () => {
  const rows = draftFrom(old(), words, fileAt)
  // The Pin's centre is 60 + 20 of 160 across and -10 + 5 of 80 down. 40 by 10 becomes a square of the same area.
  expect(rows.piece.find((p) => p.id === 'home/photo')).toMatchObject({
    kind: 'item', media_id: 'photo', alt: 'A moth', pin_media_id: 'pin', pin_x: 0.5, pin_y: -0.0625, pin_width: 20, pin_rotation: 15,
  })
  expect(placed(rows, 'home/photo')).toMatchObject({ x: 180, y: 90, width: 160, rotation: -4 })
})

test('pieces that shared a place in the stack keep the order they were drawn in', () => {
  const rows = draftFrom(old(), words, fileAt)
  const order = rows.placement.filter((p) => p.arrangement === 'desktop').sort((a, b) => a.stack - b.stack)
  expect(order.map((p) => p.piece_id)).toEqual(['home/star@desktop', 'home/photo', 'home/music'])
})

test('on the phone a piece keeps its desktop rotation unless it was given another', () => {
  const rows = draftFrom(old(), words, fileAt)
  // 80 wide and, by the old box of 160 by 80, 40 tall: its centre is 60, 220.
  expect(placed(rows, 'home/photo', 'phone')).toMatchObject({ x: 60, y: 220, width: 80, rotation: -4, stack: 2 })
  expect(placed(rows, 'home/music', 'phone')).toMatchObject({ rotation: 7, stack: 1 })
})

test('two pieces on a Board whose files have the same name stay apart', () => {
  const twin: OldPiece = { path: '/home/photo.jpg', defaultPosition: at(300, 300, 100, 100, 40) }
  const site = old({ fixedImages: [label, star, twin] }, [{ p: '/home/photo.jpg', x: 0, y: 500, w: 50, z: 3 }])
  const rows = draftFrom(site, { ...words, pictures: { ...words.pictures, 'home/photo.jpg': 'A sign' } }, (path) =>
    path.endsWith('photo.jpg') ? files['home/sign.png']! : fileAt(path))
  expect(rows.piece.map((p) => p.id)).toEqual(['home/photo', 'home/music', 'home/star@desktop', 'home/photo-2'])
  expect(placed(rows, 'home/photo-2')).toMatchObject({ x: 350, y: 350, width: 100 })
  expect(placed(rows, 'home/photo-2', 'phone')).toMatchObject({ x: 25, y: 525, width: 50 })
})

test('the phone can show a picture made for it, in its own proportions', () => {
  const site = old()
  Object.assign(site.boards.home!.phone.nodes[0]!, { picture: 'lettering/photo.png' })
  const rows = draftFrom(site, words, fileAt)
  // Its box is 80 wide at 20, 200, and 1 to 2: 160 tall, so its centre is 60, 280.
  expect(placed(rows, 'home/photo', 'phone')).toMatchObject({ x: 60, y: 280, width: 80, media_id: 'narrow' })
  expect(placed(rows, 'home/photo')).toMatchObject({ width: 160, media_id: null })
  expect(rows.media.map((m) => m.id)).toContain('narrow')
})

test('a star on both Arrangements becomes a Decoration on each', () => {
  const rows = draftFrom(old({}, [{ p: '/stars/star.png', x: 0, y: 0, w: 10, z: 0 }]), words, fileAt)
  expect(rows.piece.filter((p) => p.kind === 'decoration').map((p) => [p.id, p.alt])).toEqual([
    ['home/star@desktop', ''], ['home/star@phone', ''],
  ])
  expect(rows.placement.filter((p) => p.piece_id.startsWith('home/star'))).toHaveLength(2)
})

test('the Header and Credit are left out: they are in the code', () => {
  const header = ['/assets/LW-LOGO.PNG', 'home/EXPLORE.PNG', '/assets/CONTACT.PNG', '/home/site-credit.png']
  const fixedImages = [label, star, ...header.map((path) => ({ path, defaultPosition: at(1, 1, 9, 9, 99) }))]
  const rows = draftFrom(old({ fixedImages }, [{ p: 'home/EXPLORE.PNG', x: 8, y: 4, w: 62, z: 300 }]), words, fileAt)
  expect(rows.piece.map((p) => p.id)).toEqual(['home/photo', 'home/music', 'home/star@desktop'])
})

test('links open a Project, a Board or an outside address, and lettering without one is plain', () => {
  const sign: OldPiece = { path: '/home/sign.png', defaultPosition: at(0, 0, 10, 10, 1) }
  const more = { ...words, pictures: { ...words.pictures, 'home/sign.png': 'New York, NY' } }
  const site = old({ fixedImages: [label, star, sign] }, [{ p: '/home/sign.png', x: 0, y: 0, w: 10 }])
  const find = (rows: ReturnType<typeof draftFrom>, id: string) => rows.piece.find((p) => p.id === id)
  const rows = draftFrom(site, more, fileAt)
  expect(find(rows, 'home/photo')).toMatchObject({ link_project_id: 'music/moths', link_board: null, link_url: null })
  expect(find(rows, 'home/music')).toMatchObject({ kind: 'label', link_project_id: null, link_board: 'music' })
  expect(find(rows, 'home/sign')).toMatchObject({ kind: 'plain', link_project_id: null, link_board: null, link_url: null })
  const outside = draftFrom(site, { ...more, otherLinks: { 'home home/sign.png': 'https://example.com/' } }, fileAt)
  expect(find(outside, 'home/sign')).toMatchObject({ kind: 'plain', link_url: 'https://example.com/' })
})

test('a Project gets an address without its apostrophe, and the old one forwards', () => {
  const rows = draftFrom(old(), words, fileAt)
  expect(rows.project).toEqual([
    {
      id: 'music/moths', category: 'music', slug: 'moths', name: 'Moth’s',
      title_media_id: 'title', description_media_id: 'words', description_text: 'About moths.',
    },
  ])
  expect(rows.forward).toEqual([{ category: 'music', slug: "moth's", project_id: 'music/moths' }])
})

test('a Gallery keeps its order, and identical files are stored and described once', () => {
  const rows = draftFrom(old(), words, fileAt)
  expect(rows.gallery_entry).toEqual([
    { id: 'music/moths/1', project_id: 'music/moths', media_id: 'film', alt: 'Moths flying', position: 1 },
    { id: 'music/moths/2', project_id: 'music/moths', media_id: 'photo', alt: 'A moth', position: 2 },
  ])
  expect(rows.media.map((m) => m.id).sort()).toEqual(['clip', 'film', 'music', 'photo', 'pin', 'star', 'title', 'words'])
  expect(Object.fromEntries(rows.media.filter((m) => m.ready).map((m) => [m.id, m.ready]))).toEqual({ star: 'star', pin: 'pin', clip: 'pin' })
})

test.each<[string, Partial<OldWords>, string]>([
  ['a picture nobody described', { pictures: { 'assets/music.png': 'Music', 'projects/music/moths/film.mp4': 'Moths' } }, 'home/photo'],
  ['a Project nobody named', { projects: {} }, "music/moth's"],
  ['a Label that is not on the Board', { labels: { ...words.labels, 'home assets/gone.png': '/music' } }, 'home assets/gone.png'],
  ['a link to a Project that does not exist', { labels: { 'home assets/music.png': '/music/gone' } }, '/music/gone'],
])('%s stops the carry-over', (_, change, named) => {
  expect(() => draftFrom(old(), { ...words, ...change }, fileAt)).toThrow(named)
})
