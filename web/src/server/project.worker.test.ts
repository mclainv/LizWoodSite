import { beforeAll, beforeEach, expect, test } from 'vitest'
import { loadTestSite, migrate, rows, run } from '../../test-site/database.ts'
import { fixedPages } from '../../test-site/fixed-pages.ts'
import { createProject, moveProject } from './project.ts'
import { remove } from './removal.ts'
import { saveCopy } from './save-copy.ts'

beforeAll(migrate)
beforeEach(loadTestSite)

// The test site has one Category, so another is made up to move to.
const categories = [...fixedPages.categories, { slug: 'music' }]
const create = (id: string, name: string, category = 'puppets') => createProject(run, { id, category, name }, { categories, live: null })
const move = (id: string, category: string, live: number | null = null) => moveProject(run, { id, category }, { categories, live })
const publish = () => saveCopy(run, 'liz@example.com', categories)
const forwards = async () => (await rows('SELECT category, slug, project_id FROM forward ORDER BY category, slug')).map((f) => Object.values(f).join(' '))
const project = async (id: string) => (await rows('SELECT * FROM project WHERE id = ?1', id))[0]
const version = async () => (await rows('SELECT version FROM draft'))[0]?.version

const MOTHS = ["puppets moth's-march p-moth", 'puppets moths p-moth'] // in the test site

test('a new Project has a name and an address, and is Unfinished', async () => {
  expect(await create('p-new', 'Café Birds')).toEqual({ slug: 'cafe-birds', version: 1 })
  expect(await project('p-new')).toEqual({
    id: 'p-new', category: 'puppets', slug: 'cafe-birds', name: 'Café Birds',
    title_media_id: null, description_media_id: null, description_text: '',
  })
  expect(await rows(`SELECT id FROM finished_project WHERE id = 'p-new'`)).toEqual([])
})

test('a second Project of the same name gets an address of its own', async () => {
  expect(await create('p-new', 'Paper Boats')).toMatchObject({ slug: 'paper-boats-2' })
})

// The answer can be lost on the way, and then the Editor asks again.
test('creating the same one twice makes one', async () => {
  await create('p-new', 'Tin Birds')
  expect(await create('p-new', 'Tin Birds')).toMatchObject({ slug: 'tin-birds' })
  expect(await rows(`SELECT id FROM project WHERE name = 'Tin Birds'`)).toEqual([{ id: 'p-new' }])
})

test('a Project on the site leaves a forward behind when it moves', async () => {
  await publish()
  expect(await move('p-boats', 'music', 1)).toEqual({ slug: 'paper-boats', version: 2 })
  expect(await project('p-boats')).toMatchObject({ category: 'music', slug: 'paper-boats', name: 'Paper Boats' })
  expect(await forwards()).toEqual([...MOTHS, 'puppets paper-boats p-boats'])
  // What opens it stays where it is.
  expect(await rows(`SELECT board, link_project_id FROM piece WHERE id = 'puppets-boats'`)).toEqual([{ board: 'puppets', link_project_id: 'p-boats' }])
})

test('so does one whose copy is still on its way', async () => {
  await publish()
  await move('p-boats', 'music', null)
  expect(await forwards()).toContain('puppets paper-boats p-boats')
})

test('one that has never been on the site leaves none', async () => {
  await publish()
  await move('p-harbor', 'music', 1)
  expect(await forwards()).toEqual(MOTHS)
})

test.each([
  ['p-boats', 'a plain one'],
  ['p-garden', 'one whose address has an apostrophe, which new ones never have'],
  ['p-moth', 'one with older addresses'],
])('moving %s away and back leaves the Draft as it was: %s', async (id) => {
  await publish()
  const before = await project(id)
  await move(id, 'music', 1)
  await move(id, 'puppets', 1)
  expect(await project(id)).toEqual(before)
  expect(await forwards()).toEqual(MOTHS)
})

test('it gets its old address back even if it had another in between', async () => {
  await create('p-other', 'Paper Boats', 'music')
  await publish()
  expect(await move('p-boats', 'music', 1)).toMatchObject({ slug: 'paper-boats-2' })
  expect(await move('p-boats', 'puppets', 1)).toMatchObject({ slug: 'paper-boats' })
})

test('a move published and then taken back forwards the other way', async () => {
  await publish()
  await move('p-boats', 'music', 1)
  await publish()
  expect(await move('p-boats', 'puppets', 2)).toMatchObject({ slug: 'paper-boats' })
  expect(await forwards()).toEqual(['music paper-boats p-boats', ...MOTHS])
})

test('nobody else can take the address it left', async () => {
  await publish()
  await move('p-boats', 'music', 1)
  expect(await createProject(run, { id: 'p-new', category: 'puppets', name: 'Paper Boats' }, { categories, live: 1 }))
    .toMatchObject({ slug: 'paper-boats-2' })
})

test('moving a Project to where it is changes nothing', async () => {
  expect(await move('p-moth', 'puppets')).toMatchObject({ slug: 'moth-parade' })
  expect(await forwards()).toEqual(MOTHS)
})

test('what can’t be done is refused and changes nothing', async () => {
  await expect(create('p-new', 'Tin Birds', 'sculpture')).rejects.toThrow('no Category sculpture')
  await expect(move('p-boats', 'sculpture')).rejects.toThrow('no Category sculpture')
  await remove(run, { kind: 'project', id: 'p-boats', by: 'liz', live: null })
  // In words: trying again would never help.
  expect(await move('p-boats', 'music')).toEqual({ refused: 'That Project has been removed.' })
  expect(await version()).toBe(1)
})
