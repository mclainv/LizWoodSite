import { env } from 'cloudflare:workers'
import { beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { loadTestSite, migrate, rows, run } from '../../test-site/database.ts'
import { fixedPages } from '../../test-site/fixed-pages.ts'
import { dailyJob } from './daily-job.ts'
import { discard } from './discard.ts'
import { progressOf, publish } from './publish.ts'
import { remove, restore, type Removable } from './removal.ts'
import { saveCopy } from './save-copy.ts'

beforeAll(migrate)
beforeEach(async () => {
  await loadTestSite()
  const { objects } = await env.BACKUPS.list()
  if (objects.length > 0) await env.BACKUPS.delete(objects.map((object) => object.key))
})

const NOW = new Date('2026-12-28T10:00:00Z')
const by = 'liz@example.com'
/** Saves a copy, as a publish does; the first is number 1. */
const save = () => saveCopy(run, by, fixedPages.categories)
const version = async () => Number((await rows('SELECT version FROM draft'))[0]?.version)
const back = async (live: number | null = 1) => discard(run, env.BACKUPS, { version: await version(), live, now: NOW })
const refused = (why: string) => ({ refused: expect.stringContaining(why) as string })
const sql = (...statements: string[]) => run(statements.map((one) => ({ sql: one })))
async function take(kind: Removable, id: string) {
  const taken = await remove(run, { kind, id, by, live: 1 })
  if ('refused' in taken) throw new Error(taken.refused)
  return taken
}
const column = async (query: string) => (await rows(query)).map((row) => Object.values(row).join(' '))
const backups = async () => (await env.BACKUPS.list()).objects.map((object) => object.key)

/** Every row of the Draft, as the database holds it. */
async function everything() {
  const [project, gallery, forward, piece, placement] = await run(
    [
      'SELECT * FROM project ORDER BY id',
      'SELECT * FROM gallery_entry ORDER BY id',
      'SELECT * FROM forward ORDER BY category, slug',
      'SELECT * FROM piece ORDER BY id',
      'SELECT * FROM placement ORDER BY piece_id, arrangement',
    ].map((one) => ({ sql: one })),
  )
  return { project, gallery, forward, piece, placement }
}

/** A Project half made on a phone, with an Item that opens it. */
const halfMade = [
  `INSERT INTO media (id, file, width, height) VALUES ('new', 'new/1.jpg', 30, 20)`,
  `INSERT INTO project (id, category, slug, name) VALUES ('half', 'puppets', 'half-made', 'Half Made')`,
  `INSERT INTO gallery_entry VALUES ('g-half', 'half', 'new', '', 1)`,
  `INSERT INTO piece (id, board, kind, media_id, link_project_id) VALUES ('half-label', 'puppets', 'label', 'new', 'half')`,
  `INSERT INTO placement (piece_id, arrangement, x, y, width, stack) VALUES ('half-label', 'phone', 1, 2, 3, 4), ('half-label', 'desktop', 5, 6, 7, 8)`,
]

test('a bad afternoon is undone, and the Unfinished Projects are kept', async () => {
  await save()
  const live = await everything()
  await sql(
    `UPDATE placement SET x = x + 40, rotation = 12`, // before the half-made Label is added
    `UPDATE piece SET alt = 'changed' WHERE id = 'home-moon'`,
    `UPDATE project SET slug = 'boats', name = 'Boats' WHERE id = 'p-boats'`,
    `INSERT INTO forward VALUES ('puppets', 'paper-boats', 'p-boats')`,
    `UPDATE gallery_entry SET position = -position`,
    // A new finished Project with an Item, and a new star.
    `INSERT INTO project VALUES ('new-p', 'puppets', 'tin-birds', 'Tin Birds', 'moon', 'moon', 'Birds.')`,
    `INSERT INTO gallery_entry VALUES ('g-new', 'new-p', 'moon', '', 1)`,
    `INSERT INTO piece (id, board, kind, media_id, link_project_id) VALUES ('new-label', 'puppets', 'label', 'moon', 'new-p')`,
    `INSERT INTO piece (id, board, kind, media_id) VALUES ('new-star', 'home', 'decoration', 'star')`,
    // An Item of the site now opens the half-made Project.
    ...halfMade,
    `UPDATE piece SET link_project_id = 'half' WHERE id = 'puppets-boats'`,
  )
  await take('project', 'p-garden')
  await take('piece', 'home-moth')

  await back()

  const after = await everything()
  // Apart from what the Unfinished Projects hold, everything is as the copy has it.
  const others = (list: Record<string, unknown>[]) =>
    list.filter((row) => !['half', 'p-harbor', 'g-half', 'g-harbor-1', 'half-label', 'puppets-harbor'].includes(String(row.piece_id ?? row.id)))
  for (const table of ['project', 'gallery', 'forward', 'piece', 'placement'] as const) {
    expect(others(after[table]!), table).toEqual(others(live[table]!))
  }
  // Those are as the Draft left them.
  expect(await column(`SELECT position FROM gallery_entry WHERE id = 'g-harbor-1'`)).toEqual(['-1'])
  expect(await column(`SELECT x, rotation FROM placement WHERE piece_id = 'puppets-harbor' AND arrangement = 'desktop'`))
    .toEqual(['740 12'])
  expect(await column(`SELECT id FROM project ORDER BY id`)).toEqual(['half', 'p-boats', 'p-garden', 'p-harbor', 'p-moth'])
  expect(await column(`SELECT id, project_id FROM gallery_entry WHERE project_id IN ('half', 'p-harbor') ORDER BY id`))
    .toEqual(['g-half half', 'g-harbor-1 p-harbor'])
  expect(await column(`SELECT id, link_project_id FROM piece WHERE link_project_id IN ('half', 'p-harbor') ORDER BY id`))
    .toEqual(['half-label half', 'puppets-harbor p-harbor'])
  expect(await column(`SELECT arrangement, x, rotation FROM placement WHERE piece_id = 'half-label' ORDER BY arrangement`))
    .toEqual(['desktop 5 0', 'phone 1 0'])
  // What came back is no longer in Recently removed.
  expect(await column(`SELECT name FROM removal`)).toEqual([])
})

test('the Draft as it was is saved to the backup bucket first', async () => {
  await save()
  await sql(`UPDATE placement SET x = 999 WHERE piece_id = 'home-moth' AND arrangement = 'desktop'`)
  await back()
  expect(await backups()).toEqual(['discard/2026-12-28T10:00:00.000Z-version-1.json'])
  const saved = await env.BACKUPS.get('discard/2026-12-28T10:00:00.000Z-version-1.json')
  const draft = await saved!.json<{ placement: { piece_id: string; x: number }[]; project: { id: string }[] }>()
  expect(draft.placement.find((p) => p.piece_id === 'home-moth' && p.x === 999)).toBeDefined()
  expect(draft.project.map((p) => p.id)).toEqual(['p-boats', 'p-garden', 'p-harbor', 'p-moth'])
})

test('if the backup cannot be saved, nothing is discarded', async () => {
  await save()
  await sql(`UPDATE placement SET x = 999`)
  const full = { put: vi.fn(() => Promise.reject(new Error('no room'))) } as unknown as R2Bucket
  await expect(discard(run, full, { version: 1, live: 1, now: NOW })).rejects.toThrow('backup of the Draft could not be saved')
  expect(await column('SELECT DISTINCT x FROM placement')).toEqual(['999'])
})

test('a discard that fails half way changes nothing', async () => {
  await save()
  // A copy that can't go back in: it places a piece it doesn't have.
  await sql(`UPDATE published SET site = json_insert(site, '$.placement[#]',
    json('{"piece_id":"nobody","arrangement":"desktop","x":1,"y":1,"width":1,"rotation":0,"stack":1,"waiting":0}'))`)
  await sql(`UPDATE placement SET x = 999`)
  const before = await everything()
  await expect(back()).rejects.toThrow(/constraint/i)
  expect(await everything()).toEqual(before)
})

test('the Draft goes back to the copy that is live, and newer ones are withdrawn', async () => {
  await save() // 1, live
  await sql(`UPDATE piece SET alt = 'second' WHERE id = 'home-moon'`)
  await save() // 2, withdrawn already
  await sql(`UPDATE published SET withdrawn_at = '2026-12-01 09:00:00' WHERE number = 2`)
  await sql(`UPDATE piece SET alt = 'third' WHERE id = 'home-moon'`)
  await save() // 3, never went live

  await back()

  expect(await column(`SELECT alt FROM piece WHERE id = 'home-moon'`)).toEqual(['A paper moon'])
  expect(await column('SELECT number, withdrawn_at FROM published ORDER BY number'))
    .toEqual(['1 ', '2 2026-12-01 09:00:00', '3 2026-12-28 10:00:00'])
})

test('what a failed publish removed comes back, out of Recently removed', async () => {
  await save()
  await take('project', 'p-moth')
  await save()
  await back(1)
  expect(await column(`SELECT id FROM project WHERE id = 'p-moth'`)).toEqual(['p-moth'])
  expect(await column('SELECT id FROM removal')).toEqual([])
})

test('what the live copy no longer has stays removed, and can still be restored', async () => {
  await save()
  await take('piece', 'home-moon')
  await save() // 2, live
  await back(2)
  expect(await column(`SELECT id FROM piece WHERE id = 'home-moon'`)).toEqual([])
  expect(await column('SELECT kind, off_site_at IS NOT NULL FROM removal')).toEqual(['piece 1'])
})

test('a Gallery image removed since the live copy comes back', async () => {
  await save()
  await take('gallery_entry', 'g-moth-2')
  await back()
  expect(await column(`SELECT id FROM gallery_entry WHERE project_id = 'p-moth' ORDER BY position`)).toEqual(['g-moth-1', 'g-moth-2'])
  expect(await column('SELECT id FROM removal')).toEqual([])
})

test.each([
  ['a Project of the live site', 'paper-boats', 'paper-boats-2'],
  ['an old address of one', 'moths', 'moths-2'],
])('an Unfinished Project at the address of %s moves aside', async (_, taken, given) => {
  await save()
  await sql(
    `UPDATE project SET slug = 'elsewhere' WHERE id = 'p-boats'`,
    `DELETE FROM forward WHERE slug = 'moths'`,
    `INSERT INTO project (id, category, slug, name) VALUES ('half', 'puppets', '${taken}', 'Half Made')`,
  )
  await back()
  expect(await column(`SELECT slug FROM project WHERE id = 'half'`)).toEqual([given])
  expect(await column(`SELECT slug FROM project WHERE id = 'p-boats'`)).toEqual(['paper-boats'])
  expect(await column(`SELECT slug FROM forward WHERE project_id = 'p-moth' ORDER BY slug`)).toEqual(["moth's-march", 'moths'])
})

test.each([
  ['there is no copy', null],
  ['the live copy is not in the database', 9],
])('nothing is discarded when %s', async (_, live) => {
  expect(await back(live)).toEqual(refused('no published site to go back to'))
  expect(await column('SELECT count(*) FROM project')).toEqual(['4'])
  expect(await backups()).toEqual([])
})

test('a Draft that has changed since it was read is left alone', async () => {
  await save()
  await sql(`UPDATE placement SET x = 999`)
  expect(await discard(run, env.BACKUPS, { version: 0, live: 1, now: NOW })).toEqual(refused('has just changed'))
  expect(await column('SELECT DISTINCT x FROM placement')).toEqual(['999'])
  expect(await backups()).toEqual([])
})

test('of two people discarding at once, one is turned away', async () => {
  await save()
  await take('piece', 'home-moon')
  const now = await version()
  const both = await Promise.all([1, 2].map(() => discard(run, env.BACKUPS, { version: now, live: 1, now: NOW })))
  expect(both).toContainEqual({ version: now + 1 })
  expect(both).toContainEqual(refused('has just changed'))
  expect(await column(`SELECT count(*) FROM piece WHERE id = 'home-moon'`)).toEqual(['1'])
})

test('nothing is discarded while a publish is on its way, and it can be once that has failed', async () => {
  await save()
  await sql(`UPDATE piece SET alt = 'second' WHERE id = 'home-moon'`)
  await publish(run, {
    by, version: await version(), categories: fixedPages.categories, askForBuild: () => Promise.resolve(true), now: NOW,
  })
  expect(await back()).toEqual(refused('still on its way'))

  await discard(run, env.BACKUPS, { version: await version(), live: 1, now: new Date('2026-12-28T10:25:00Z') })
  expect(await column(`SELECT alt FROM piece WHERE id = 'home-moon'`)).toEqual(['A paper moon'])
})

test('a removed new Project can still be restored after what opened it went back', async () => {
  await save()
  await sql(
    `INSERT INTO project VALUES ('new-p', 'puppets', 'tin-birds', 'Tin Birds', 'moon', 'moon', 'Birds.')`,
    `INSERT INTO gallery_entry VALUES ('g-new', 'new-p', 'moon', '', 1)`,
    // An Item of the site now opens it.
    `UPDATE piece SET link_project_id = 'new-p' WHERE id = 'puppets-boats'`,
  )
  const { removal } = await take('project', 'new-p')
  await back()
  await restore(run, removal)
  expect(await column(`SELECT link_project_id FROM piece WHERE id = 'puppets-boats'`)).toEqual(['p-boats'])
  expect(await column(`SELECT id FROM gallery_entry WHERE project_id = 'new-p'`)).toEqual(['g-new'])
  expect(await column(`SELECT count(*) FROM placement WHERE piece_id = 'puppets-boats'`)).toEqual(['2'])
})

/** A file in the table and the bucket, uploaded long ago. */
async function upload(id: string) {
  await env.MEDIA.put(`new/${id}.png`, id)
  await sql(`INSERT INTO media (id, file, width, height, added_at) VALUES ('${id}', 'new/${id}.png', 1, 1, '2026-01-01 00:00:00')`)
}
/** The daily job on a later day. */
const daily = (at: string) =>
  dailyJob({ run, media: env.MEDIA, backups: env.BACKUPS, live: 1, now: new Date(at) })
const stillThere = async (id: string) => ({
  row: (await column(`SELECT id FROM media WHERE id = '${id}'`)).length === 1,
  object: (await env.MEDIA.head(`new/${id}.png`)) !== null,
})

test('the files of discarded work are kept another 30 days, for the backup to be of use', async () => {
  await save()
  await upload('tin')
  await sql(
    `INSERT INTO project VALUES ('new-p', 'puppets', 'tin-birds', 'Tin Birds', 'tin', 'tin', 'Birds.')`,
    `INSERT INTO gallery_entry VALUES ('g-new', 'new-p', 'tin', '', 1)`,
  )
  await back()
  await daily('2026-12-29T09:00:00Z')
  expect(await stillThere('tin')).toEqual({ row: true, object: true })
  await daily('2027-01-27T11:00:00Z') // over 30 days after the discard
  expect(await stillThere('tin')).toEqual({ row: false, object: false })
})

test('the backup holds what Recently removed held, so that nothing is nowhere', async () => {
  await save()
  await upload('late')
  await sql(`INSERT INTO gallery_entry VALUES ('g-late', 'p-moth', 'late', 'Added since', 3)`)
  await take('project', 'p-moth')

  await back()

  // The Project is back as the copy has it, without the photo, and its entry is gone.
  expect(await column(`SELECT id FROM gallery_entry WHERE project_id = 'p-moth' ORDER BY id`)).toEqual(['g-moth-1', 'g-moth-2'])
  expect(await column('SELECT id FROM removal')).toEqual([])
  const [key] = await backups()
  const saved = await (await env.BACKUPS.get(key!))!.json<{
    media: { id: string; file: string }[]
    removal: { kind: string; name: string; contents: { gallery_entry: { id: string; media_id: string }[] } }[]
  }>()
  expect(saved.removal).toMatchObject([{ kind: 'project', name: 'Moth Parade' }])
  expect(saved.removal[0]!.contents.gallery_entry).toContainEqual(
    { id: 'g-late', project_id: 'p-moth', media_id: 'late', alt: 'Added since', position: 3 },
  )
  expect(saved.media).toContainEqual({ id: 'late', file: 'new/late.png', kind: 'image', width: 1, height: 1, visible: null })
  await daily('2026-12-29T09:00:00Z')
  expect(await stillThere('late')).toEqual({ row: true, object: true })
})

test('nothing is discarded while an earlier build is still running, though the newest has failed', async () => {
  await save() // 1, live
  const send = async (taken: boolean, alt: string) => {
    await sql(`UPDATE piece SET alt = '${alt}' WHERE id = 'home-moon'`)
    await publish(run, {
      by, version: await version(), categories: fixedPages.categories, askForBuild: () => Promise.resolve(taken), now: NOW,
    })
  }
  await send(true, 'second') // 2, building
  await send(false, 'third') // 3, its hook did not answer

  expect(await back()).toEqual(refused('still on its way'))
  expect(await column(`SELECT alt FROM piece WHERE id = 'home-moon'`)).toEqual(['third'])
  expect(await column('SELECT number FROM published WHERE withdrawn_at IS NOT NULL')).toEqual([])
  // The page is told the same, so that it doesn't offer what would be refused.
  expect(await progressOf(run, 1, NOW)).toEqual({ state: 'failed', number: 3, live: 1, onItsWay: true })

  // Once it has gone live, or has been waited for long enough, the way is clear.
  expect(await progressOf(run, 2, NOW)).toMatchObject({ onItsWay: false })
  await discard(run, env.BACKUPS, { version: await version(), live: 1, now: new Date('2026-12-28T10:25:00Z') })
  expect(await column('SELECT number FROM published WHERE withdrawn_at IS NOT NULL ORDER BY number')).toEqual(['2', '3'])
})
