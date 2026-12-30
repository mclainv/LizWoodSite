import { beforeAll, beforeEach, expect, test } from 'vitest'
import { loadTestSite, migrate, rows, run } from '../../test-site/database.ts'
import { fixedPages } from '../../test-site/fixed-pages.ts'
import { freeAddress } from './address.ts'
import { remove, restore, type Removable } from './removal.ts'
import { saveCopy } from './save-copy.ts'

beforeAll(migrate)
beforeEach(loadTestSite)

/** Every row of the Draft, as the database holds it. */
async function everything() {
  const [project, gallery, forward, piece, placement] = await run(
    [
      'SELECT * FROM project ORDER BY id',
      'SELECT * FROM gallery_entry ORDER BY id',
      'SELECT * FROM forward ORDER BY category, slug',
      'SELECT * FROM piece ORDER BY id',
      'SELECT * FROM placement ORDER BY piece_id, arrangement',
    ].map((sql) => ({ sql })),
  )
  return { project, gallery, forward, piece, placement }
}
const ids = async (table: 'project' | 'gallery_entry' | 'piece') =>
  (await rows(`SELECT id FROM ${table} ORDER BY id`)).map((row) => row.id)
const ask = (kind: Removable, id: string, live: number | null = null) =>
  remove(run, { kind, id, by: 'liz@example.com', live })
/** Removes something, where nothing is expected to stand in the way. */
async function take(kind: Removable, id: string, live: number | null = null) {
  const taken = await ask(kind, id, live)
  if ('refused' in taken) throw new Error(taken.refused)
  return taken
}
const refused = (why: string) => ({ refused: expect.stringContaining(why) as string })
const publish = () => saveCopy(run, 'liz@example.com', fixedPages.categories)
const version = async () => (await rows('SELECT version FROM draft'))[0]?.version

test.each([
  ['piece', 'home-moon', 'A paper moon, on the home Board'],
  ['piece', 'home-star-phone', 'A Decoration, on the home Board'],
  ['gallery_entry', 'g-moth-2', 'Paper moths, in the Gallery of Moth Parade'],
  ['project', 'p-moth', 'Moth Parade'],
] as const)('a removed %s (%s) comes back exactly as it was', async (kind, id, name) => {
  const before = await everything()
  const { removal } = await take(kind, id)
  expect(await ids(kind)).not.toContain(id)
  expect(await rows('SELECT kind, name, removed_by, off_site_at FROM removal')).toEqual([
    { kind, name, removed_by: 'liz@example.com', off_site_at: null },
  ])

  await restore(run, removal)
  expect(await everything()).toEqual(before)
  expect(await rows('SELECT id FROM removal')).toEqual([])
})

test('a removed Project takes its Gallery, its old addresses and what opens it', async () => {
  await take('project', 'p-moth')
  expect(await ids('project')).toEqual(['p-boats', 'p-garden', 'p-harbor'])
  expect(await ids('gallery_entry')).toEqual(['g-boats-1', 'g-garden-1', 'g-garden-2', 'g-garden-3', 'g-harbor-1'])
  expect(await rows('SELECT slug FROM forward')).toEqual([])
  expect(await ids('piece')).not.toEqual(expect.arrayContaining(['home-moth', 'puppets-moth', 'puppets-label']))
  expect(await rows(`SELECT count(*) AS n FROM placement WHERE piece_id IN ('home-moth', 'puppets-moth', 'puppets-label')`))
    .toEqual([{ n: 0 }])
  const [entry] = await rows('SELECT contents FROM removal')
  const contents = JSON.parse(String(entry?.contents)) as Record<string, unknown[]>
  expect(Object.fromEntries(Object.entries(contents).map(([table, taken]) => [table, taken.length]))).toEqual({
    project: 1, gallery_entry: 2, forward: 2, piece: 3, placement: 6,
  })
})

test('each removal and restore counts as a change to the Draft', async () => {
  const { removal, version: afterRemoving } = await take('piece', 'home-moon')
  expect(afterRemoving).toBe(1)
  expect(await restore(run, removal)).toEqual({ version: 2 })
  expect(await version()).toBe(2)
})

test('a removal goes by the id the Editor gave it, so sending it again does no harm', async () => {
  const sent = { kind: 'piece', id: 'home-moon', removal: 'r-1', by: 'liz@example.com', live: null } as const
  expect(await remove(run, sent)).toEqual({ removal: 'r-1', version: 1 })
  expect(await remove(run, sent)).toEqual(refused('not in the Draft'))
  expect(await rows('SELECT id FROM removal')).toEqual([{ id: 'r-1' }])
  expect(await restore(run, 'r-1')).toEqual({ version: 2 })
})

test('removing what is not there is refused and changes nothing', async () => {
  expect(await ask('piece', 'home-sun')).toEqual(refused('not in the Draft'))
  expect(await version()).toBe(0)
  expect(await rows('SELECT id FROM removal')).toEqual([])
})

test('the last thing in the Gallery of a Project on the site stays', async () => {
  await publish()
  expect(await ask('gallery_entry', 'g-boats-1', 1)).toEqual(refused('only thing in the Gallery of Paper Boats'))
  expect(await ids('gallery_entry')).toContain('g-boats-1')
  expect(await rows('SELECT id FROM removal')).toEqual([])
  expect(await version()).toBe(1)
})

test('it stays too while the copy that has it is still on its way', async () => {
  await publish()
  expect(await ask('gallery_entry', 'g-boats-1', null)).toEqual(refused('only thing'))
})

test('a Project not yet on the site may be left with an empty Gallery', async () => {
  await take('gallery_entry', 'g-boats-1')
  expect(await ids('gallery_entry')).not.toContain('g-boats-1')
})

test('a Gallery with something else in it may lose one', async () => {
  await publish()
  await take('gallery_entry', 'g-moth-1', 1)
  expect(await ids('gallery_entry')).not.toContain('g-moth-1')
})

test.each([
  ['piece', 'home-moth'],
  ['gallery_entry', 'g-moth-2'],
] as const)('a %s waits for its removed Project to come back first', async (kind, id) => {
  const part = await take(kind, id)
  const project = await take('project', 'p-moth')
  expect(await restore(run, part.removal)).toEqual(refused('Restore Moth Parade first'))
  await restore(run, project.removal)
  await restore(run, part.removal)
  expect(await ids(kind)).toContain(id)
})

test('a piece whose Project is gone altogether cannot come back', async () => {
  const { removal } = await take('piece', 'home-moth')
  await run([{ sql: `DELETE FROM project WHERE id = 'p-moth'` }])
  expect(await restore(run, removal)).toEqual(refused('no longer there'))
  expect(await ids('piece')).not.toContain('home-moth')
})

test.each([
  ['its address', `UPDATE project SET slug = 'moth-parade' WHERE id = 'p-boats'`],
  ['an old address of its', `UPDATE project SET slug = 'moths' WHERE id = 'p-boats'`],
  ['its address with a forward', `INSERT INTO forward VALUES ('puppets', 'moth-parade', 'p-boats')`],
  ['an old address with a forward', `INSERT INTO forward VALUES ('puppets', 'moths', 'p-boats')`],
])('a Project stays removed once another has taken %s', async (_, sql) => {
  const { removal } = await take('project', 'p-moth')
  await run([{ sql }])
  const before = await everything()
  expect(await restore(run, removal)).toEqual(refused('taken the address of Moth Parade'))
  expect(await everything()).toEqual(before)
})

test('restoring twice puts back one', async () => {
  const { removal } = await take('piece', 'home-moon')
  const both = await Promise.all([restore(run, removal), restore(run, removal)])
  expect(both.filter((one) => 'refused' in one)).toEqual([refused('no longer in Recently removed')])
  expect((await ids('piece')).filter((id) => id === 'home-moon')).toEqual(['home-moon'])
})

test('a removal can be restored after it has been published', async () => {
  const before = await everything()
  const { removal } = await take('project', 'p-moth')
  await publish()
  expect(await rows('SELECT off_site_at IS NOT NULL AS published FROM removal')).toEqual([{ published: 1 }])
  await restore(run, removal)
  expect(await everything()).toEqual(before)
})

const address = (name: string, live: number | null = null, category = 'puppets') => freeAddress(run, category, name, live)

test('a name nothing holds is used as it is, in its own Category', async () => {
  expect(await address('Tin Birds')).toBe('tin-birds')
  expect(await address('Paper Boats', null, 'music')).toBe('paper-boats')
})

test('a name already held gets a number', async () => {
  expect(await address('Paper Boats')).toBe('paper-boats-2')
  expect(await address('Moths')).toBe('moths-2') // an old address
  await run([{ sql: `UPDATE project SET slug = 'paper-boats-2' WHERE id = 'p-moth'` }])
  expect(await address('Paper Boats')).toBe('paper-boats-3')
})

test('a removed Project keeps its address and its old ones', async () => {
  await take('project', 'p-moth')
  expect(await address('Moth Parade')).toBe('moth-parade-2')
  expect(await address('Moths')).toBe('moths-2')
})

test('an address the site still uses is held, though the Draft has moved on', async () => {
  await publish()
  await run([{ sql: `UPDATE project SET slug = 'boats' WHERE id = 'p-boats'` }, { sql: 'DELETE FROM forward' }])
  expect(await address('Paper Boats', 1)).toBe('paper-boats-2')
  expect(await address('Moths', 1)).toBe('moths-2')
})
