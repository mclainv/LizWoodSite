import { expect, test } from 'vitest'
import { draft as rows } from '../../test-site/draft.ts'
import { pageOf, placeFrom, placeOf } from './places.ts'

const draft = { shape: 1, ...rows }

test('a piece is seen on its Board, and a Gallery entry with its Project', () => {
  expect(placeOf({ kind: 'piece', id: 'puppets-garden' }, draft)).toEqual({ board: 'puppets' })
  expect(placeOf({ kind: 'project', id: 'p-moth' }, draft)).toEqual({ project: 'p-moth' })
  expect(placeOf({ kind: 'gallery_entry', id: 'g-boats-1' }, draft)).toEqual({ project: 'p-boats' })
})

test('a piece and a Project of the same id, as the old site gave them, are not mixed up', () => {
  const same = { ...draft, piece: draft.piece.map((one) => (one.id === 'puppets-moth' ? { ...one, id: 'p-moth', board: 'home' } : one)) }
  expect(same.piece.some(({ id }) => id === 'p-moth')).toBe(true)
  expect(placeOf({ kind: 'project', id: 'p-moth' }, same)).toEqual({ project: 'p-moth' })
  expect(placeOf({ kind: 'piece', id: 'p-moth' }, same)).toEqual({ board: 'home' })
})

test('what is gone is seen where it was', () => {
  const without = { ...draft, gallery_entry: [], piece: [] }
  expect(placeOf({ kind: 'gallery_entry', id: 'g-boats-1' }, without)).toBeUndefined()
  expect(placeOf({ kind: 'gallery_entry', id: 'g-boats-1' }, without, draft)).toEqual({ project: 'p-boats' })
})

test('an address says one place, and nonsense in it says none', () => {
  expect(placeFrom({ project: 'p-moth', page: 'removed' })).toEqual({ project: 'p-moth' })
  expect(placeFrom({ page: 'projects', board: 'music' })).toEqual({ page: 'projects' })
  expect(placeFrom({ board: 'music' })).toEqual({ board: 'music' })
  expect(placeFrom({ page: 'nonsense', project: 3 })).toEqual({})
  expect(placeFrom({ board: 'music', preview: true })).toEqual({ board: 'music', preview: true })
  expect(placeFrom({ preview: 'nonsense' })).toEqual({})
})

test('the preview opens at the page of the place, and at Home where visitors have none', () => {
  expect(pageOf({ board: 'puppets' }, draft)).toBe('/puppets')
  expect(pageOf({ project: 'p-garden' }, draft)).toBe("/puppets/night's-garden")
  for (const place of [{}, { board: 'home' }, { page: 'projects' as const }, { project: 'gone' }]) expect(pageOf(place, draft)).toBe('/')
})
