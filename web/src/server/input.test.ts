import { expect, test } from 'vitest'
import { removeInput, restoreInput, versionInput } from './input.ts'

test('what the page sends is taken, and nothing else with it', () => {
  expect(versionInput({ version: 3, also: 'this' })).toEqual({ version: 3 })
  expect(removeInput({ kind: 'piece', id: 'home-moon' })).toEqual({ kind: 'piece', id: 'home-moon' })
  expect(restoreInput({ removal: 'abc' })).toEqual({ removal: 'abc' })
})

test.each([
  ['no version', () => versionInput({})],
  ['a version in words', () => versionInput({ version: '3' })],
  ['half a version', () => versionInput({ version: 1.5 })],
  ['nothing at all', () => versionInput(undefined)],
  ['a table that can’t be removed from', () => removeInput({ kind: 'published', id: '1' })],
  ['no id', () => removeInput({ kind: 'piece', id: '' })],
  ['a removal that isn’t a name', () => restoreInput({ removal: ['a'] })],
])('%s is refused', (_, read) => {
  expect(read).toThrow('Bad request')
})
