import { expect, test } from 'vitest'
import { draft as rows } from '../../test-site/draft.ts'
import { applyEdits, differing, joinEdits, undoOf } from './apply-edits.ts'
import type { Edits } from './edits.ts'
import type { Draft } from './what-changed.ts'

const draft: Draft = { shape: 1, ...rows }
const moth = { piece_id: 'home-moth', arrangement: 'desktop' } as const
const edits: Edits = {
  change: {
    placement: [{ ...moth, x: 10 }, { ...moth, x: 20, y: 30 }, { ...moth, arrangement: 'phone', waiting: 1 }],
    piece: [{ id: 'home-moon', alt: 'The moon' }],
  },
}
const place = (from: Draft, arrangement = 'desktop') =>
  from.placement.find((p) => p.piece_id === 'home-moth' && p.arrangement === arrangement)

test('edits change only what they name, the later winning', () => {
  const after = applyEdits(draft, edits)
  expect(place(after)).toEqual({ ...place(draft), x: 20, y: 30 })
  expect(place(after, 'phone')).toEqual({ ...place(draft, 'phone'), waiting: 1 })
  expect(after.piece.find((p) => p.id === 'home-moon')?.alt).toBe('The moon')
  expect(after.placement.filter((p) => p.piece_id !== 'home-moth')).toEqual(draft.placement.filter((p) => p.piece_id !== 'home-moth'))
})

test('what the edits leave alone stays the very same rows, so nothing else is drawn again', () => {
  const after = applyEdits(draft, edits)
  expect(after.project).toBe(draft.project)
  expect(after.piece[0]).toBe(draft.piece[0])
})

test('the undo of edits puts back every value they changed', () => {
  expect(applyEdits(applyEdits(draft, edits), undoOf(draft, edits))).toEqual(draft)
})

test('a row that is no longer there is left out of the undo, and changing it changes nothing', () => {
  const lost: Edits = { change: { piece: [{ id: 'gone', alt: 'x' }] } }
  expect(applyEdits(draft, lost)).toEqual(draft)
  expect(undoOf(draft, lost)).toEqual({ change: { piece: [] } })
})

test('new rows are added once', () => {
  const piece = { ...draft.piece[0]!, id: 'new' }
  const add: Edits = { add: { piece: [piece] } }
  expect(applyEdits(applyEdits(draft, add), add).piece).toEqual([...draft.piece, piece])
})

test('joined edits do what the two do one after the other', () => {
  const later: Edits = { add: { piece: [{ ...draft.piece[0]!, id: 'new' }] }, change: { placement: [{ ...moth, y: 99 }] } }
  const joined = joinEdits(edits, later)
  expect(applyEdits(draft, joined)).toEqual(applyEdits(applyEdits(draft, edits), later))
  expect(joined.change?.placement).toHaveLength(2)
})

test('only what differs from the Draft is worth saving', () => {
  const { x, y } = place(draft)!
  expect(differing(draft, { change: { placement: [{ ...moth, x, y }] } })).toBeUndefined()
  expect(differing(draft, { change: { placement: [{ ...moth, x, y: 5 }], piece: [{ id: 'home-moon', alt: 'A paper moon' }] } })).toEqual({
    change: { placement: [{ ...moth, y: 5 }] },
  })
})
