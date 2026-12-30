import { env } from 'cloudflare:workers'
import { beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { loadTestSite, migrate, rows, run } from '../../test-site/database.ts'
import { fixedPages } from '../../test-site/fixed-pages.ts'
import { dailyJob } from './daily-job.ts'
import { remove } from './removal.ts'
import { saveCopy } from './save-copy.ts'

beforeAll(migrate)
beforeEach(async () => {
  await loadTestSite()
  await sql(`UPDATE media SET added_at = '2026-01-01 00:00:00'`)
  for (const bucket of [env.MEDIA, env.BACKUPS]) {
    const { objects } = await bucket.list()
    if (objects.length > 0) await bucket.delete(objects.map((object) => object.key))
  }
})

// A Tuesday; the Monday before it is 2027-01-04.
const NOW = new Date('2027-01-05T09:00:00Z')
const MONDAY = new Date('2027-01-04T09:00:00Z')
const by = 'liz@example.com'
const sql = (...statements: string[]) => run(statements.map((one) => ({ sql: one })))
const column = async (query: string) => (await rows(query)).map((row) => Object.values(row).join(' '))
const daily = (live: number | null = null, { now = NOW, media = env.MEDIA } = {}) =>
  dailyJob({ run, media, backups: env.BACKUPS, live, now })
const keys = async (bucket: R2Bucket) => (await bucket.list()).objects.map((object) => object.key)

/** A file in the table and the bucket, used by nothing. */
async function spare(id: string, added = '2026-01-01 00:00:00') {
  await env.MEDIA.put(`spare/${id}.png`, id)
  await sql(`INSERT INTO media (id, file, width, height, added_at) VALUES ('${id}', 'spare/${id}.png', 1, 1, '${added}')`)
}
const spares = () => column(`SELECT id FROM media WHERE file GLOB 'spare/*' ORDER BY id`)
const showing = (id: string) => `INSERT INTO piece (id, board, kind, media_id) VALUES ('shows-${id}', 'home', 'decoration', '${id}')`

test('a removal is dropped 30 days after it left the site', async () => {
  await sql(
    ...[['old', `'2026-12-06 09:00:00'`], ['young', `'2026-12-06 09:00:01'`], ['unpublished', 'NULL']].map(
      ([id, at]) => `INSERT INTO removal (id, kind, name, removed_by, contents, removed_at, off_site_at)
        VALUES ('${id}', 'piece', 'A star', 'liz', '{}', '2026-01-01 00:00:00', ${at})`,
    ),
  )
  await daily()
  expect(await column('SELECT id FROM removal ORDER BY id')).toEqual(['unpublished', 'young'])
})

type Copy = { live?: string; withdrawn?: string; files?: string[] }
/** Copies numbered from 1, with when each was found live or was withdrawn. */
async function copies(...list: Copy[]) {
  await run(
    list.map(({ live, withdrawn, files = [] }) => ({
      sql: `INSERT INTO published (published_by, published_at, live_at, withdrawn_at, site) VALUES ('liz', '2026-01-01 00:00:00', ?, ?, ?)`,
      params: [live ?? null, withdrawn ?? null, JSON.stringify({ shape: 1, media: files.map((id) => ({ id })) })],
    })),
  )
}
const numbers = () => column('SELECT number FROM published ORDER BY number')

test('copies that stopped being live over 30 days ago are dropped', async () => {
  await copies(
    { live: '2026-09-01 00:00:00' }, // 1: replaced in October
    { live: '2026-10-01 00:00:00' }, // 2: replaced 20 days ago
    {}, // 3: never found live, gone with 2
    { live: '2026-12-16 00:00:00' }, // 4: replaced by 5, the live one
    {}, // 5
  )
  await daily(5)
  expect(await numbers()).toEqual(['2', '3', '4', '5'])
})

test('the live copy is noted as found, and counts from then', async () => {
  await copies({ live: '2026-09-01 00:00:00' }, {}, {})
  await daily(2)
  expect(await column('SELECT live_at FROM published WHERE number = 2')).toEqual(['2027-01-05 09:00:00'])
  expect(await numbers()).toEqual(['1', '2', '3']) // 1 was live until today
  await daily(3, { now: new Date('2027-02-05T09:00:00Z') })
  await daily(3, { now: new Date('2027-03-08T09:00:00Z') })
  expect(await numbers()).toEqual(['2', '3']) // the newest two stay
})

test('the live copy, the newest and the one behind it are never dropped', async () => {
  const long = '2026-01-01 00:00:00'
  await copies({ live: long }, { live: long }, { live: long }, { live: long }, { live: long })
  await daily(2)
  expect(await numbers()).toEqual(['2', '4', '5'])
})

test('a withdrawn copy is dropped 30 days after it was withdrawn, and does not count as the newest', async () => {
  await copies(
    { live: '2026-09-01 00:00:00' }, {}, // 1 is live, 2 behind the newest
    {}, // 3
    { withdrawn: '2026-11-01 00:00:00' }, // 4
    { withdrawn: '2026-12-30 00:00:00' }, // 5
  )
  await daily(1)
  expect(await numbers()).toEqual(['1', '2', '3', '5'])
})

test('without knowing what is live, no copy is dropped', async () => {
  const long = '2026-01-01 00:00:00'
  await copies({ live: long }, { live: long }, { live: long }, { withdrawn: long })
  await daily(null)
  expect(await numbers()).toEqual(['1', '2', '3', '4'])
})

test('a file is deleted once nothing has a use for it, if it is over 30 days old', async () => {
  for (const id of ['unused', 'drafted', 'removed', 'copied']) await spare(id)
  await spare('recent', '2026-12-20 00:00:00')
  await sql(showing('drafted'), showing('removed'))
  await remove(run, { kind: 'piece', id: 'shows-removed', by, live: null })
  await copies({ files: ['copied'] })

  await daily()

  expect(await spares()).toEqual(['copied', 'drafted', 'recent', 'removed'])
  expect(await keys(env.MEDIA)).toEqual(['spare/copied.png', 'spare/drafted.png', 'spare/recent.png', 'spare/removed.png'])
})

test('a ready-made file stays though nothing uses it', async () => {
  await spare('kept')
  await sql(`UPDATE media SET ready = 'pin' WHERE id = 'kept'`)
  await daily()
  expect(await spares()).toEqual(['kept'])
})

test.each([
  ['a title picture', `UPDATE project SET title_media_id = 'kept' WHERE id = 'p-boats'`],
  ['a Description', `UPDATE project SET description_media_id = 'kept' WHERE id = 'p-boats'`],
  ['a Gallery', `UPDATE gallery_entry SET media_id = 'kept' WHERE id = 'g-boats-1'`],
  ['a Pin', `UPDATE piece SET pin_media_id = 'kept' WHERE id = 'home-moon'`],
  ['the phone’s own picture', `UPDATE placement SET media_id = 'kept' WHERE piece_id = 'home-moon'`],
])('a file used as %s stays, in the Draft and in Recently removed', async (_, use) => {
  await spare('kept')
  await sql(use)
  await daily()
  expect(await spares()).toEqual(['kept'])
  await remove(run, { kind: 'project', id: 'p-boats', by, live: null })
  await remove(run, { kind: 'piece', id: 'home-moon', by, live: null })
  await daily()
  expect(await spares()).toEqual(['kept'])
})

test('a removed file goes once its removal and every copy with it have gone', async () => {
  await spare('once')
  await sql(showing('once'), `INSERT INTO placement (piece_id, arrangement, x, y, width, stack) VALUES ('shows-once', 'phone', 1, 1, 1, 1)`)
  await saveCopy(run, by, fixedPages.categories) // 1, with it
  await remove(run, { kind: 'piece', id: 'shows-once', by, live: 1 })
  await saveCopy(run, by, fixedPages.categories) // 2, without
  await saveCopy(run, by, fixedPages.categories) // 3
  await daily(3) // 3 is found live
  expect(await spares()).toEqual(['once'])
  await sql(`UPDATE removal SET off_site_at = '2027-01-01 00:00:00'`)
  await daily(3, { now: new Date('2027-02-05T09:00:00Z') })
  expect(await column('SELECT id FROM removal')).toEqual([])
  expect(await numbers()).toEqual(['2', '3'])
  expect(await spares()).toEqual([])
  expect(await keys(env.MEDIA)).toEqual([])
})

test('a file the bucket will not delete keeps its row, and goes the next day', async () => {
  await spare('stuck')
  await sql(`UPDATE media SET kind = 'video' WHERE id = 'stuck'`)
  const before = await rows(`SELECT * FROM media WHERE id = 'stuck'`)
  const busy = { delete: vi.fn(() => Promise.reject(new Error('busy'))) } as unknown as R2Bucket
  await expect(daily(null, { media: busy })).rejects.toThrow('busy')
  expect(await rows(`SELECT * FROM media WHERE id = 'stuck'`)).toEqual(before)
  await daily()
  expect(await spares()).toEqual([])
  expect(await keys(env.MEDIA)).toEqual([])
})

test('running twice does no more than running once', async () => {
  await spare('unused')
  await copies({ live: '2026-09-01 00:00:00' }, { live: '2026-10-01 00:00:00' }, {}, {})
  await daily(4)
  const after = [await numbers(), await column('SELECT id FROM media ORDER BY id')]
  await daily(4)
  expect([await numbers(), await column('SELECT id FROM media ORDER BY id')]).toEqual(after)
})

test('on Mondays every table is saved to the backup bucket, before anything goes', async () => {
  await spare('unused')
  await saveCopy(run, by, fixedPages.categories)
  await daily(null, { now: MONDAY })

  expect(await keys(env.BACKUPS)).toEqual(['export/2027-01-04T09:00:00.000Z.json'])
  const saved = await (await env.BACKUPS.get('export/2027-01-04T09:00:00.000Z.json'))!.json<Record<string, Record<string, unknown>[]>>()
  expect(Object.keys(saved)).toEqual(
    expect.arrayContaining(['draft', 'forward', 'gallery_entry', 'media', 'piece', 'placement', 'project', 'published', 'removal']),
  )
  expect(saved.draft).toEqual([{ id: 1, version: 1 }])
  expect(saved.media?.map((m) => m.id)).toContain('unused')
  expect(saved.forward).toContainEqual({ category: 'puppets', slug: "moth's-march", project_id: 'p-moth' })
  expect(saved.placement).toHaveLength(22)
  expect(saved.published).toMatchObject([{ number: 1, published_by: by }])
})

test('on other days nothing is exported', async () => {
  await daily()
  expect(await keys(env.BACKUPS)).toEqual([])
})
