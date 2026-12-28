import type { Picture, Piece, Pin, Placement } from '../src/content/stored-board.ts'

// The test site's three Boards, in the stored form (docs/adr/0003).

export const pictures: Picture[] = [
  { id: 'moon', file: 'home/cut-out-moon.png', width: 64, height: 64 }, // a cut-out: clear outside the circle
  { id: 'label-puppets', file: 'home/label-puppets.png', width: 80, height: 24 },
  { id: 'moth', file: 'puppets/moth-parade.png', width: 90, height: 60 },
  { id: 'label-moth', file: 'puppets/label-moth-parade.png', width: 70, height: 20 },
  { id: 'garden', file: "puppets/night's-garden.PNG", width: 60, height: 80 },
  { id: 'boats', file: 'puppets/paper-boats.png', width: 100, height: 50 },
  { id: 'words-wide', file: 'about/words-wide.png', width: 120, height: 40 },
  { id: 'words-phone', file: 'about/words-phone.png', width: 50, height: 96 },
  { id: 'polaroid', file: 'about/polaroid.png', width: 48, height: 56 },
  { id: 'star', file: 'stars/star.png', width: 20, height: 20 },
  { id: 'pink-pin', file: 'pins/pink-pin.png', width: 16, height: 16 },
]

const pin: Pin = { pictureId: 'pink-pin', x: 0.5, y: 0.05, width: 40, rotation: 0 }

export const pieces: Piece[] = [
  // Home
  { id: 'home-moth', board: '/', kind: 'item', pictureId: 'moth', alt: 'Paper moths', link: '/puppets/moth-parade', pin },
  // An Item that opens nothing, and is a cut-out.
  { id: 'home-moon', board: '/', kind: 'item', pictureId: 'moon', alt: 'A paper moon', link: null, pin: { ...pin, y: 0.1, rotation: -20 } },
  { id: 'home-label', board: '/', kind: 'label', pictureId: 'label-puppets', alt: 'Shadow puppets', link: '/puppets', pin: null },
  { id: 'home-star-desktop', board: '/', kind: 'decoration', pictureId: 'star', alt: '', link: null, pin: null },
  { id: 'home-star-phone', board: '/', kind: 'decoration', pictureId: 'star', alt: '', link: null, pin: null },
  // The Category's Board
  { id: 'puppets-moth', board: '/puppets', kind: 'item', pictureId: 'moth', alt: 'Paper moths', link: '/puppets/moth-parade', pin },
  { id: 'puppets-garden', board: '/puppets', kind: 'item', pictureId: 'garden', alt: 'A garden at night', link: "/puppets/night's-garden", pin },
  { id: 'puppets-boats', board: '/puppets', kind: 'item', pictureId: 'boats', alt: 'Paper boats', link: '/puppets/paper-boats', pin },
  { id: 'puppets-label', board: '/puppets', kind: 'label', pictureId: 'label-moth', alt: 'Moth Parade', link: '/puppets/moth-parade', pin: null },
  // About
  { id: 'about-words', board: '/about', kind: 'plain', pictureId: 'words-wide', alt: 'Words about the artist', link: null, pin: null },
  { id: 'about-polaroid', board: '/about', kind: 'item', pictureId: 'polaroid', alt: 'The artist', link: 'https://example.com/', pin },
]

type Spot = Pick<Placement, 'x' | 'y' | 'width' | 'stack'> & Partial<Placement>
const place = (pieceId: string, arrangement: Placement['arrangement'], spot: Spot): Placement => ({
  rotation: 0,
  waiting: false,
  pictureId: null,
  ...spot,
  pieceId,
  arrangement,
})

export const placements: Placement[] = [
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
  place('puppets-boats', 'phone', { x: 195, y: 900, width: 230, stack: 3, waiting: true }), // not yet placed by Liz
  place('puppets-label', 'desktop', { x: 300, y: 530, width: 200, stack: 4 }),
  place('puppets-label', 'phone', { x: 195, y: 400, width: 160, stack: 4 }),

  place('about-words', 'desktop', { x: 900, y: 430, width: 700, stack: 1 }),
  place('about-words', 'phone', { x: 195, y: 420, width: 280, stack: 1, pictureId: 'words-phone' }), // its own phone picture
  place('about-polaroid', 'desktop', { x: 300, y: 430, width: 260, rotation: -3, stack: 2 }),
  place('about-polaroid', 'phone', { x: 195, y: 900, width: 200, rotation: -3, stack: 2 }),
]
