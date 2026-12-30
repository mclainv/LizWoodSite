import { expect, test } from 'vitest'
import { editsInput, moveProjectInput, newProjectInput, removeInput, restoreInput, versionInput } from './input.ts'

test('what the page sends is taken, and nothing else with it', () => {
  expect(versionInput({ version: 3, also: 'this' })).toEqual({ version: 3 })
  const removal = { kind: 'piece', id: 'home-moon', removal: 'r-1' }
  expect(removeInput({ ...removal, by: 'me' })).toEqual(removal)
  expect(restoreInput({ removal: 'abc' })).toEqual({ removal: 'abc' })
})

test.each([
  ['no version', () => versionInput({})],
  ['a version in words', () => versionInput({ version: '3' })],
  ['half a version', () => versionInput({ version: 1.5 })],
  ['nothing at all', () => versionInput(undefined)],
  ['a table that can’t be removed from', () => removeInput({ kind: 'published', id: '1', removal: 'r-1' })],
  ['no id', () => removeInput({ kind: 'piece', id: '', removal: 'r-1' })],
  ['a removal without an id of its own', () => removeInput({ kind: 'piece', id: 'home-moon' })],
  ['a removal that isn’t a name', () => restoreInput({ removal: ['a'] })],
])('%s is refused', (_, read) => {
  expect(read).toThrow('Bad request')
})

const spot = { piece_id: 'home-moon', arrangement: 'phone' }
const row = { x: 1, y: 2, width: 3, rotation: 0, stack: 1.5, waiting: 0, media_id: null }
const entry = { id: 'g', project_id: 'p', media_id: 'm', alt: '', position: 2 }

test('edits are taken as they are, and nothing else with them', () => {
  const edits = {
    add: { placement: [{ ...spot, ...row }], gallery_entry: [entry] },
    change: { piece: [{ id: 'home-label', link_project_id: null, link_board: null, link_url: 'mailto:liz@example.com' }] },
  }
  expect(editsInput(edits)).toEqual(edits)
  expect(editsInput({
    change: { placement: [{ ...spot, x: -4.5, media_id: 'm' }], media: [{ id: 'm', file: 'f' }] }, // neither is hers to change
    more: 1,
  })).toEqual({ change: { placement: [{ ...spot, x: -4.5 }] } })
})

test('a new or renamed Project is called what was typed, without the spaces around it', () => {
  expect(newProjectInput({ id: 'p-1', category: 'music', name: '  Tin Birds ' })).toEqual({ id: 'p-1', category: 'music', name: 'Tin Birds' })
  expect(editsInput({ change: { project: [{ id: 'p-1', name: ' Tin Birds' }] } })).toEqual({ change: { project: [{ id: 'p-1', name: 'Tin Birds' }] } })
  expect(moveProjectInput({ id: 'p-1', category: 'fineart' })).toEqual({ id: 'p-1', category: 'fineart' })
})

test.each([
  ['a change that doesn’t say to what', () => editsInput({ change: { piece: [{ alt: 'A moon' }] } })],
  ['a change of nothing', () => editsInput({ change: { piece: [{ id: 'home-moon' }] } })],
  ['a row that isn’t whole', () => editsInput({ add: { gallery_entry: [{ ...entry, alt: undefined }] } })],
  ['rows that aren’t a list', () => editsInput({ change: { piece: { id: 'home-moon', alt: '' } } })],
  ['more rows than any Board has', () => editsInput({ add: { gallery_entry: Array(1001).fill(entry) } })],
  ['a third Arrangement', () => editsInput({ change: { placement: [{ ...spot, arrangement: 'tablet', x: 1 }] } })],
  ['a place that isn’t a number', () => editsInput({ change: { placement: [{ ...spot, x: NaN }] } })],
  ['a size of nothing', () => editsInput({ change: { placement: [{ ...spot, width: 0 }] } })],
  ['a link that would run code', () => editsInput({ change: { piece: [{ id: 'home-label', link_url: 'javascript:alert(1)' }] } })],
  ['half a link', () => editsInput({ change: { piece: [{ id: 'home-label', link_url: 'example.com' }] } })],
  ['a name of only spaces', () => newProjectInput({ id: 'p-1', category: 'music', name: '  ' })],
  ['a Project with no Category', () => moveProjectInput({ id: 'p-1' })],
  ['edits that are empty', () => editsInput({})],
])('%s is refused', (_, read) => {
  expect(read).toThrow('Bad request')
})
