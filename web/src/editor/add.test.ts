import { expect, test } from 'vitest'
import { draft as rows } from '../../test-site/draft.ts'
import { frameOf } from '../board/frame.ts'
import type { ReadyFile } from '../server/editor-data.ts'
import { newPiece, openInstead } from './add.ts'
import { applyEdits } from './apply-edits.ts'
import { piecesOn } from './desk.ts'
import { framesTouch } from './geometry.ts'
import type { Draft } from './what-changed.ts'

const draft: Draft = { shape: 1, ...rows }
const file = (id: string) => draft.media.find((one) => one.id === id)!
const ready: ReadyFile[] = [{ ...file('pink-pin'), ready: 'pin' }, { ...file('pink-pin'), id: 'new-pin', ready: 'pin' }, { ...file('star'), ready: 'star' }]
const photo = { id: 'photo', file: 'photo-1.jpg', kind: 'image' as const, width: 300, height: 200 }
const add = (what: Partial<Parameters<typeof newPiece>[2]> = {}) =>
  newPiece(draft, ready, { board: 'home', kind: 'item', file: photo, view: 'desktop', ...what })
const places = (made: ReturnType<typeof newPiece>) => Object.fromEntries(made.placement.map((p) => [p.arrangement, p]))

test('a new picture is placed where she is working, and waits in the other view', () => {
  const made = add()
  const { desktop, phone } = places(made)
  expect(desktop).toMatchObject({ waiting: 0 })
  expect(phone).toMatchObject({ waiting: 1 })
  expect(places(add({ view: 'phone' }))).toMatchObject({ desktop: { waiting: 1 }, phone: { waiting: 0 } })
  expect(made.media).toEqual([photo])
  expect(new Set(made.placement.map((p) => p.piece_id))).toEqual(new Set([made.piece[0]!.id]))
  // On top of everything there.
  const stacks = draft.placement.filter((p) => p.piece_id.startsWith('home-') && p.arrangement === 'desktop').map((p) => p.stack)
  expect(desktop!.stack).toBeGreaterThan(Math.max(...stacks))
})

test('a picture of a Project opens it, and waits in the other view beside what opens the same', () => {
  const made = add({ board: 'puppets', project: 'p-boats', alt: 'Boats again' })
  expect(made.piece[0]).toMatchObject({ link_project_id: 'p-boats', alt: 'Boats again' })
  const its = places(made).phone!
  const boats = draft.placement.find((p) => p.piece_id === 'puppets-boats' && p.arrangement === 'phone')!
  const elsewhere = places(add({ board: 'puppets' })).phone!
  expect(Math.abs(its.y - boats.y)).toBeLessThan(Math.abs(elsewhere.y - boats.y))
})

test('it is put where she is looking, if that is known, and stays on the Board', () => {
  expect(places(add({ view: 'phone', at: { x: 195, y: 700 } })).phone).toMatchObject({ x: 195, y: 700, waiting: 0 })
  expect(places(add({ at: { x: 9000, y: -50 } })).desktop).toMatchObject({ x: 1500, y: 0 })
})

test('a picture has a Pin, the one this Board has fewest of, and a Label has none', () => {
  expect(add().piece[0]).toMatchObject({ kind: 'item', board: 'home', media_id: 'photo', alt: '', pin_media_id: 'new-pin', pin_x: 0.5 })
  expect(add().piece[0]!.pin_width).toBeGreaterThan(0)
  expect(add({ kind: 'label' }).piece[0]).toMatchObject({ kind: 'label', pin_media_id: null, pin_x: null, pin_y: null, pin_width: null, pin_rotation: null })
})

test('a star is only in the view she is working in, as large as that star is elsewhere there', () => {
  const made = add({ kind: 'decoration', file: file('star') })
  expect(made.placement).toHaveLength(1)
  const like = draft.placement.find((p) => p.arrangement === 'desktop' && draft.piece.some((q) => q.id === p.piece_id && q.media_id === 'star'))!
  expect(made.placement[0]).toMatchObject({ arrangement: 'desktop', width: like.width, waiting: 0 })
  expect(add({ kind: 'decoration', file: file('star'), view: 'phone' }).placement[0]).toMatchObject({ arrangement: 'phone' })
})

test('told what it opens while it waits, it goes to wait beside that', () => {
  const { media, piece, placement } = add({ board: 'puppets' })
  const { id } = piece[0]!
  const before = applyEdits({ ...draft, media: [...draft.media, ...media] }, { add: { piece, placement } })
  const pieces = piecesOn(before, ready, 'puppets')
  const boats = pieces.find((one) => one.id === 'puppets-boats')!
  const edits = openInstead(pieces.find((one) => one.id === id)!, boats.opens, pieces, ready)
  const after = piecesOn(applyEdits(before, edits), ready, 'puppets').find((one) => one.id === id)!
  expect(after.opens).toEqual(boats.opens)
  expect(after.waiting).toEqual(['phone'])
  expect(framesTouch(frameOf(after, 'phone', 'piece'), frameOf(boats, 'phone', 'piece'))).toBe(true)
  // Where she has placed it, it stays.
  expect(after.spots.desktop).toEqual(pieces.find((one) => one.id === id)!.spots.desktop)
})
