import type { DraftRows } from '../build/draft-rows.ts'

// The test site's Draft, as rows of the Draft's tables, with the awkward cases
// found in the real content. e2e/seed.ts loads it and saves it as a copy.
type PieceRow = DraftRows['piece'][number]
type PlacementRow = DraftRows['placement'][number]

const image = (id: string, file: string, width: number, height: number) => ({ id, file, kind: 'image' as const, width, height })

const piece = (id: string, board: string, kind: PieceRow['kind'], media_id: string, rest: Partial<PieceRow> = {}): PieceRow => ({
  id, board, kind, media_id, alt: '',
  link_project_id: null, link_board: null, link_url: null,
  pin_media_id: null, pin_x: null, pin_y: null, pin_width: null, pin_rotation: null,
  ...rest,
})
const pin = { pin_media_id: 'pink-pin', pin_x: 0.5, pin_y: 0.05, pin_width: 40, pin_rotation: 0 }

type Spot = Pick<PlacementRow, 'x' | 'y' | 'width' | 'stack'> & Partial<PlacementRow>
const place = (piece_id: string, arrangement: PlacementRow['arrangement'], spot: Spot): PlacementRow => ({
  rotation: 0, waiting: 0, media_id: null, ...spot, piece_id, arrangement,
})

export const draft: DraftRows = {
  media: [
    // A cut-out: clear outside the circle, as its map says.
    { ...image('moon', 'home/cut-out-moon.png', 64, 64), visible: '{"w":16,"h":16,"cells":"AAAH8B/4P/w//n/+f/5//n/+f/5//n/+P/wf+A/wAAA="}' },
    image('label-puppets', 'home/label-puppets.png', 80, 24),
    image('moth', 'puppets/moth-parade.png', 90, 60),
    image('label-moth', 'puppets/label-moth-parade.png', 70, 20),
    image('garden', "puppets/night's-garden.PNG", 60, 80), // capitals and an apostrophe: media addresses are exact
    image('boats', 'puppets/paper-boats.png', 100, 50),
    image('words-wide', 'about/words-wide.png', 1200, 400), // large enough to be sent in several sizes
    image('words-phone', 'about/words-phone.png', 50, 96),
    image('polaroid', 'about/polaroid.png', 48, 56),
    image('star', 'stars/star.png', 20, 20),
    image('star-phone', 'stars/star-phone.png', 20, 20),
    image('pink-pin', 'pins/pink-pin.png', 16, 16),
    { id: 'moth-film', file: 'puppets/moth-parade.mp4', kind: 'video', width: 64, height: 36 },
    image('label-garden', "puppets/label-night's-garden.png", 240, 40),
    image('label-boats', 'puppets/label-paper-boats.png', 200, 40),
    image('garden-wide', 'puppets/garden-wide.png', 1200, 800),
    image('garden-tall', 'puppets/garden-tall.png', 600, 900),
  ],

  project: [
    {
      id: 'p-moth', category: 'puppets', slug: 'moth-parade', name: 'Moth Parade',
      title_media_id: 'label-moth', description_media_id: 'words-wide',
      description_text: 'A Project with a video first in its Gallery.',
    },
    {
      id: 'p-garden', category: 'puppets', slug: "night's-garden", name: "Night's Garden", // an apostrophe in both
      title_media_id: 'label-garden', description_media_id: 'words-wide',
      description_text: 'A Project with an apostrophe in its address.',
    },
    {
      id: 'p-boats', category: 'puppets', slug: 'paper-boats', name: 'Paper Boats',
      title_media_id: 'label-boats', description_media_id: 'words-wide',
      description_text: 'A plain Project.',
    },
    {
      // Unfinished: it has no title picture and no Description yet.
      id: 'p-harbor', category: 'puppets', slug: 'glass-harbor', name: 'Glass Harbor',
      title_media_id: null, description_media_id: null, description_text: '',
    },
  ],

  gallery_entry: [
    { id: 'g-moth-1', project_id: 'p-moth', media_id: 'moth-film', alt: 'Moths crossing a lamp', position: 1 },
    { id: 'g-moth-2', project_id: 'p-moth', media_id: 'moth', alt: 'Paper moths', position: 2 },
    { id: 'g-garden-1', project_id: 'p-garden', media_id: 'garden', alt: 'A garden at night', position: 1 },
    { id: 'g-garden-2', project_id: 'p-garden', media_id: 'garden-wide', alt: 'A garden wall', position: 2 },
    { id: 'g-garden-3', project_id: 'p-garden', media_id: 'garden-tall', alt: 'A garden gate', position: 3 },
    { id: 'g-boats-1', project_id: 'p-boats', media_id: 'boats', alt: 'Paper boats', position: 1 },
    { id: 'g-harbor-1', project_id: 'p-harbor', media_id: 'boats', alt: 'A harbor', position: 1 },
  ],

  forward: [
    { category: 'puppets', slug: 'moths', project_id: 'p-moth' },
    { category: 'puppets', slug: "moth's-march", project_id: 'p-moth' },
  ],

  piece: [
    // Home
    piece('home-moth', 'home', 'item', 'moth', { alt: 'Paper moths', link_project_id: 'p-moth', ...pin }),
    // An Item that opens nothing, and is a cut-out.
    piece('home-moon', 'home', 'item', 'moon', { alt: 'A paper moon', ...pin, pin_y: 0.1, pin_rotation: -20 }),
    piece('home-label', 'home', 'label', 'label-puppets', { alt: 'Shadow puppets', link_board: 'puppets' }),
    piece('home-star-desktop', 'home', 'decoration', 'star'),
    piece('home-star-phone', 'home', 'decoration', 'star-phone'),
    // The Category's Board
    piece('puppets-moth', 'puppets', 'item', 'moth', { alt: 'Paper moths', link_project_id: 'p-moth', ...pin }),
    piece('puppets-garden', 'puppets', 'item', 'garden', { alt: 'A garden at night', link_project_id: 'p-garden', ...pin }),
    piece('puppets-boats', 'puppets', 'item', 'boats', { alt: 'Paper boats', link_project_id: 'p-boats', ...pin }),
    piece('puppets-label', 'puppets', 'label', 'label-moth', { alt: 'Moth Parade', link_project_id: 'p-moth' }),
    piece('puppets-harbor', 'puppets', 'item', 'boats', { alt: 'A harbor', link_project_id: 'p-harbor', ...pin }), // opens the Unfinished one
    // About
    piece('about-words', 'about', 'plain', 'words-wide', { alt: 'Words about the artist' }),
    piece('about-polaroid', 'about', 'item', 'polaroid', { alt: 'The artist', link_url: 'https://example.com/', ...pin }),
  ],

  placement: [
    place('home-moth', 'desktop', { x: 420, y: 400, width: 300, rotation: -4, stack: 1 }),
    place('home-moth', 'phone', { x: 130, y: 260, width: 200, rotation: -4, stack: 1 }),
    place('home-moon', 'desktop', { x: 560, y: 470, width: 220, rotation: 8, stack: 2 }), // overlaps the moths
    place('home-moon', 'phone', { x: 250, y: 330, width: 150, rotation: 8, stack: 2 }),
    place('home-label', 'desktop', { x: 420, y: 640, width: 240, stack: 1.5 }), // a stack value between two others
    place('home-label', 'phone', { x: 130, y: 440, width: 180, stack: 1.5 }),
    place('home-star-desktop', 'desktop', { x: 1200, y: 300, width: 40, rotation: 15, stack: 0 }),
    place('home-star-phone', 'phone', { x: 330, y: 180, width: 30, stack: 0 }),

    place('puppets-moth', 'desktop', { x: 300, y: 350, width: 320, rotation: 3, stack: 1 }),
    place('puppets-moth', 'phone', { x: 195, y: 260, width: 260, rotation: 3, stack: 1 }),
    place('puppets-garden', 'desktop', { x: 760, y: 450, width: 260, rotation: -6, stack: 2 }),
    place('puppets-garden', 'phone', { x: 140, y: 620, width: 200, rotation: -6, stack: 2 }),
    place('puppets-boats', 'desktop', { x: 1150, y: 400, width: 340, stack: 3 }),
    place('puppets-boats', 'phone', { x: 195, y: 900, width: 230, stack: 3, waiting: 1 }), // not yet placed by Liz
    place('puppets-label', 'desktop', { x: 300, y: 530, width: 200, stack: 4 }),
    place('puppets-label', 'phone', { x: 195, y: 400, width: 160, stack: 4 }),

    place('about-words', 'desktop', { x: 900, y: 430, width: 700, stack: 1 }),
    place('about-words', 'phone', { x: 195, y: 420, width: 280, stack: 1, media_id: 'words-phone' }), // its own phone picture
    place('about-polaroid', 'desktop', { x: 300, y: 430, width: 260, rotation: -3, stack: 2 }),
    place('about-polaroid', 'phone', { x: 195, y: 900, width: 200, rotation: -3, stack: 2 }),
    place('puppets-harbor', 'desktop', { x: 700, y: 700, width: 200, stack: 5 }),
    place('puppets-harbor', 'phone', { x: 195, y: 1100, width: 200, stack: 5, waiting: 1 }),
  ],
}
