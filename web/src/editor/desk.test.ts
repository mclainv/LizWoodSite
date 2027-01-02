import { expect, test } from 'vitest'
import { draft as rows } from '../../test-site/draft.ts'
import { frameOf } from '../board/frame.ts'
import { applyEdits } from './apply-edits.ts'
import { moveTo, nameOf, piecesOn, restack, shownAt, under, withMove, type DeskPiece } from './desk.ts'
import type { Draft } from './what-changed.ts'

const draft: Draft = { shape: 1, ...rows }
const home = piecesOn(draft, [], 'home')
const find = (pieces: DeskPiece[], id: string) => pieces.find((p) => p.id === id)!
const stacks = (from: Draft, arrangement: string) =>
  from.placement
    .filter((p) => p.arrangement === arrangement && p.piece_id.startsWith('home-'))
    .sort((a, b) => a.stack - b.stack)
    .map((p) => p.piece_id)

test('a Board’s pieces are drawn from the Draft, Waiting ones and all', () => {
  expect(home.map((p) => p.id)).toEqual(['home-moth', 'home-moon', 'home-label', 'home-star-desktop', 'home-star-phone'])
  expect(find(home, 'home-moon')).toMatchObject({
    kind: 'item',
    picture: { file: 'home/cut-out-moon.png', width: 64, height: 64 },
    alt: 'A paper moon',
    pin: { picture: { file: 'pins/pink-pin.png' }, x: 0.5, y: 0.1, width: 40, rotation: -20 },
    spots: { desktop: { x: 560, y: 470, width: 220, rotation: 8, stack: 2 }, phone: { x: 250 } },
    waiting: [],
  })
  const puppets = piecesOn(draft, [], 'puppets')
  expect(find(puppets, 'puppets-boats').waiting).toEqual(['phone'])
  expect(puppets.map((p) => p.id)).toContain('puppets-harbor') // it opens an Unfinished Project
  expect(find(piecesOn(draft, [], 'about'), 'about-words').spots.phone?.picture?.file).toBe('about/words-phone.png')
})

test('a Pin just chosen from the ready-made ones is found, though the Draft did not use it', () => {
  const tape = { id: 'tape', file: 'pins/tape.png', kind: 'image' as const, width: 30, height: 10, ready: 'pin' as const }
  const changed = applyEdits(draft, { change: { piece: [{ id: 'home-moon', pin_media_id: 'tape' }] } })
  expect(find(piecesOn(changed, [tape], 'home'), 'home-moon').pin?.picture).toEqual({ file: 'pins/tape.png', width: 30, height: 10 })
})

test('a moved piece is shown, and saved, in one Arrangement, and is no longer Waiting there', () => {
  const boats = find(piecesOn(draft, [], 'puppets'), 'puppets-boats')
  const frame = { ...frameOf(boats, 'phone', 'piece'), x: 100.123, y: 5000.456, rotation: 3.14159 }
  // Its width stays as it is, and so is left to whoever else may be changing it.
  const move = moveTo(boats, 'phone', 'piece', frame)
  expect(withMove(boats, move).spots.phone).toMatchObject({ x: 100.12, y: 5000.46, rotation: 3.14, width: 230 })
  expect(withMove(boats, move).spots.desktop).toBe(boats.spots.desktop)
  expect(move.edits).toEqual({
    change: { placement: [{ piece_id: 'puppets-boats', arrangement: 'phone', x: 100.12, y: 5000.46, rotation: 3.14, waiting: 0 }] },
  })
  const after = applyEdits(draft, move.edits)
  expect(find(piecesOn(after, [], 'puppets'), 'puppets-boats')).toEqual(withMove(boats, move))
})

test('a piece may hang over the edge, but its centre stays on the Board', () => {
  const moth = find(home, 'home-moth')
  const far = { ...frameOf(moth, 'desktop', 'piece'), x: -50, y: 900 }
  expect(withMove(moth, moveTo(moth, 'desktop', 'piece', far)).spots.desktop).toMatchObject({ x: 0, y: 860 })
  // A phone Board grows with its lowest piece, so it has no bottom to stay above.
  expect(withMove(moth, moveTo(moth, 'phone', 'piece', { ...far, x: 400 })).spots.phone).toMatchObject({ x: 390, y: 900 })
})

test('a Pin moves on its picture, in both Arrangements, and the picture stays', () => {
  const moth = find(home, 'home-moth')
  const pin = frameOf(moth, 'desktop', 'pin')
  const move = moveTo(moth, 'desktop', 'pin', { ...pin, width: 20 })
  expect(move.edits).toEqual({ change: { piece: [{ id: 'home-moth', pin_x: 0.5, pin_y: 0.05, pin_width: 20, pin_rotation: 0 }] } })
  expect(withMove(moth, move)).toEqual({ ...moth, pin: { ...moth.pin, width: 20 } })
})

test('a point finds what is under it, front to back, stars and arrows last', () => {
  // The moon lies over the moths. A label sits between them in the stack, further down the Board.
  expect(under(home, 'desktop', { x: 510, y: 440 }, 0)).toEqual(['home-moon', 'home-moth'])
  expect(under(home, 'desktop', { x: 420, y: 400 }, 0)).toEqual(['home-moth'])
  expect(under(home, 'desktop', { x: 1000, y: 100 }, 0)).toEqual([])
  const starOnTop = applyEdits(draft, { change: { placement: [{ piece_id: 'home-star-desktop', arrangement: 'desktop', x: 510, y: 440, stack: 9 }] } })
  expect(under(piecesOn(starOnTop, [], 'home'), 'desktop', { x: 510, y: 440 }, 0)).toEqual(['home-moon', 'home-moth', 'home-star-desktop'])
})

test('a miss by a little still counts, and a see-through part does not', () => {
  // The star is 40 wide, turned 15 degrees, with its centre at 1200, 300.
  expect(under(home, 'desktop', { x: 1200, y: 327 }, 0)).toEqual([])
  expect(under(home, 'desktop', { x: 1200, y: 327 }, 8)).toEqual(['home-star-desktop'])
  const seen = (id: string) => id !== 'home-moon'
  expect(under(home, 'desktop', { x: 510, y: 440 }, 0, seen)).toEqual(['home-moth'])
})

test('Forward and Backward pass the next piece it touches, not one at the far end of the Board', () => {
  // On the desktop, front to back: moon 2, label 1.5, moth 1, star 0. The label touches neither.
  const forward = restack(home, 'desktop', 'home-moth', 'forward')!
  expect(stacks(applyEdits(draft, forward), 'desktop')).toEqual(['home-star-desktop', 'home-label', 'home-moon', 'home-moth'])
  const backward = restack(home, 'desktop', 'home-moon', 'backward')!
  expect(stacks(applyEdits(draft, backward), 'desktop')).toEqual(['home-star-desktop', 'home-moon', 'home-moth', 'home-label'])
  expect(restack(home, 'desktop', 'home-moon', 'forward')).toBeUndefined()
  expect(restack(home, 'desktop', 'home-label', 'backward')).toBeUndefined()
})

test('to the front and to the back go all the way, in one Arrangement', () => {
  const front = applyEdits(draft, restack(home, 'desktop', 'home-star-desktop', 'front')!)
  expect(stacks(front, 'desktop').at(-1)).toBe('home-star-desktop')
  expect(stacks(front, 'phone')).toEqual(stacks(draft, 'phone'))
  expect(stacks(applyEdits(draft, restack(home, 'phone', 'home-moon', 'back')!), 'phone')[0]).toBe('home-moon')
  expect(restack(home, 'desktop', 'home-moon', 'front')).toBeUndefined()
})

test('two pieces can go past each other for ever, though they share the room between two others', () => {
  // All four in one place, so that each step passes exactly one.
  const heap = home.flatMap((p) => (p.spots.desktop ? [{ piece_id: p.id, arrangement: 'desktop' as const, x: 500, y: 430 }] : []))
  let now = applyEdits(draft, { change: { placement: heap } })
  expect(stacks(now, 'desktop')).toEqual(['home-star-desktop', 'home-moth', 'home-label', 'home-moon'])
  for (let turn = 0; turn < 100; turn++) {
    const [star, back, front, moon] = stacks(now, 'desktop')
    now = applyEdits(now, restack(piecesOn(now, [], 'home'), 'desktop', back!, 'forward')!)
    expect(stacks(now, 'desktop')).toEqual([star, front, back, moon])
  }
})

test('each Arrangement is drawn as if it were the only one, whatever the window', () => {
  const words = find(piecesOn(draft, [], 'about'), 'about-words')
  const { spots, picture, link } = shownAt(words, 'phone')!
  expect(spots.desktop).toBe(spots.phone)
  expect([picture.file, spots.phone?.x, link]).toEqual(['about/words-phone.png', 195, null])
  expect(shownAt(find(home, 'home-star-phone'), 'desktop')).toBeUndefined()
})

test('a piece is called by what it shows', () => {
  expect(home.map(nameOf)).toEqual(['Paper moths', 'A paper moon', 'Shadow puppets', 'Star or arrow', 'Star or arrow'])
  expect(nameOf({ ...home[0]!, alt: ' ' })).toBe('Picture without a description')
})
