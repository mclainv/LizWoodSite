import { expect, test } from 'vitest'
import { draft as rows } from '../../test-site/draft.ts'
import { placeFrom, placeOf } from './places.ts'

const draft = { shape: 1, ...rows }

test('a piece is seen on its Board, and a Gallery entry with its Project', () => {
  expect(placeOf('puppets-garden', draft)).toEqual({ board: 'puppets' })
  expect(placeOf('p-moth', draft)).toEqual({ project: 'p-moth' })
  expect(placeOf('g-boats-1', draft)).toEqual({ project: 'p-boats' })
})

test('what is gone is seen where it was', () => {
  const without = { ...draft, gallery_entry: [], piece: [] }
  expect(placeOf('g-boats-1', without)).toBeUndefined()
  expect(placeOf('g-boats-1', without, draft)).toEqual({ project: 'p-boats' })
})

test('an address says one place, and nonsense in it says none', () => {
  expect(placeFrom({ project: 'p-moth', page: 'publish' })).toEqual({ project: 'p-moth' })
  expect(placeFrom({ page: 'projects', board: 'music' })).toEqual({ page: 'projects' })
  expect(placeFrom({ board: 'music' })).toEqual({ board: 'music' })
  expect(placeFrom({ page: 'nonsense', project: 3 })).toEqual({})
})
