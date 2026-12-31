import { expect, test } from 'vitest'
import { draft as rows } from '../../test-site/draft.ts'
import type { PublishedCopy } from '../content/published-copy.ts'
import { applyEdits } from './apply-edits.ts'
import { faceOf, galleryOf, inOrder, movedTo, newEntry, newProject, projectsIn, statesOf, wrongName } from './projects.ts'
import { withRows } from './rows.ts'
import type { Draft } from './what-changed.ts'

const draft: Draft = { shape: 1, ...rows }
// Glass Harbor is Unfinished, so no copy holds it.
const live = { ...draft, project: draft.project.filter(({ id }) => id !== 'p-harbor') } as PublishedCopy
const puppets = { slug: 'puppets', title: 'Shadow puppets' }
const file = { id: 'boat', file: 'boat-1.png', kind: 'image' as const, width: 300, height: 200 }
const order = (one: Draft, project: string) => galleryOf(one, project).map(({ id }) => id)

test('Projects are listed by name', () => {
  expect(projectsIn(draft, 'puppets').map(({ name }) => name)).toEqual(['Glass Harbor', 'Moth Parade', "Night's Garden", 'Paper Boats'])
  expect(projectsIn(draft, 'music')).toEqual([])
})

test('a Project is known by the first picture in its Gallery, else by its title', () => {
  const project = (id: string) => draft.project.find((one) => one.id === id)!
  // Its Gallery starts with a video.
  expect(faceOf(draft, project('p-moth'))?.id).toBe('moth')
  expect(faceOf({ ...draft, gallery_entry: [] }, project('p-moth'))?.id).toBe('label-moth')
  expect(faceOf({ ...draft, gallery_entry: [] }, project('p-harbor'))).toBeUndefined()
})

test('a Project says how it differs from what visitors see', () => {
  expect(Object.fromEntries(statesOf(draft, live))).toEqual({ 'p-harbor': 'unfinished' })
  const renamed = applyEdits(draft, { change: { project: [{ id: 'p-boats', name: 'Tin Boats' }] } })
  expect(statesOf(renamed, live).get('p-boats')).toBe('changed')
  expect(statesOf(draft, { ...live, project: [] }).get('p-boats')).toBe('new')
  // Emptied, it would not go out at all.
  expect(statesOf({ ...draft, gallery_entry: [] }, live).get('p-boats')).toBe('unfinished')
})

test('a new Project has a name and is Unfinished', () => {
  const made = newProject('puppets', 'Tin Birds')
  const [project] = made.project!
  expect(project).toMatchObject({ category: 'puppets', name: 'Tin Birds', title_media_id: null })
  expect(statesOf(withRows(draft, made), live).get(project!.id)).toBe('unfinished')
})

test('a name is needed, and a second of the same in one Category is not taken', () => {
  expect(wrongName(draft, puppets, '')).toBe('Give it a name first.')
  expect(wrongName(draft, puppets, 'paper boats')).toBe('There is already a Project called Paper Boats in Shadow puppets.')
  expect(wrongName(draft, { slug: 'music', title: 'Music' }, 'Paper Boats')).toBeUndefined()
})

test('a new picture goes to the end of the Gallery, or starts it', () => {
  const added = newEntry(draft, 'p-garden', file)
  const [entry] = added.gallery_entry!
  expect(order(withRows(draft, added), 'p-garden')).toEqual(['g-garden-1', 'g-garden-2', 'g-garden-3', entry!.id])
  expect(newEntry({ ...draft, gallery_entry: [] }, 'p-garden', file).gallery_entry![0]!.position).toBe(1)
})

test('a Gallery can be put in another order', () => {
  const now = order(draft, 'p-garden')
  expect(movedTo(now, 'g-garden-3', 0)).toEqual(['g-garden-3', 'g-garden-1', 'g-garden-2'])
  expect(movedTo(now, 'g-garden-1', 9)).toEqual(['g-garden-2', 'g-garden-3', 'g-garden-1'])
  expect(movedTo(now, 'g-garden-1', -1)).toEqual(now)
  const after = applyEdits(draft, inOrder(movedTo(now, 'g-garden-3', 0)))
  expect(order(after, 'p-garden')).toEqual(['g-garden-3', 'g-garden-1', 'g-garden-2'])
})
