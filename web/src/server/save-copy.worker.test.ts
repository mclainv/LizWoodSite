import { beforeAll, beforeEach, expect, test } from 'vitest'
import { loadTestSite, migrate, run } from '../../test-site/database.ts'
import { fixedPages } from '../../test-site/fixed-pages.ts'
import type { PublishedCopy } from '../content/published-copy.ts'
import { NEWEST_COPY, saveCopy } from './save-copy.ts'

beforeAll(migrate)
beforeEach(loadTestSite)

async function newest(): Promise<{ number: number; site: PublishedCopy } | undefined> {
  const [rows = []] = await run([{ sql: NEWEST_COPY }])
  const row = rows[0]
  return row && { number: Number(row.number), site: JSON.parse(String(row.site)) as PublishedCopy }
}
const ids = (rows: { id: string }[]) => rows.map((row) => row.id)

test('a copy holds the Draft as it was when it was saved', async () => {
  expect(await saveCopy(run, 'liz@example.com', fixedPages.categories)).toEqual({ number: 1 })
  await run([
    { sql: `UPDATE placement SET x = 999 WHERE piece_id = 'home-moth'` },
    { sql: `DELETE FROM project WHERE id = 'p-boats'` },
  ])

  const copy = await newest()
  expect(copy?.number).toBe(1)
  expect(copy?.site.placement).toContainEqual({
    piece_id: 'home-moth', arrangement: 'desktop', x: 420, y: 400, width: 300, rotation: -4, stack: 1, waiting: 0, media_id: null,
  })
  expect(ids(copy!.site.project)).toEqual(['p-boats', 'p-garden', 'p-moth'])
  expect(copy?.site.piece).toContainEqual({
    id: 'home-moon', board: 'home', kind: 'item', media_id: 'moon', alt: 'A paper moon',
    link_project_id: null, link_board: null, link_url: null,
    pin_media_id: 'pink-pin', pin_x: 0.5, pin_y: 0.1, pin_width: 40, pin_rotation: -20,
  })
})

test('a copy says where a picture with see-through parts can be seen', async () => {
  await saveCopy(run, 'liz@example.com', fixedPages.categories)
  const { media } = (await newest())!.site
  expect(media.find(({ id }) => id === 'moon')!.visible).toMatch(/^{"w":16,"h":16,"cells":"/)
  expect(media.find(({ id }) => id === 'moth')!.visible).toBeNull()
})

test('an Unfinished Project stays behind, with its Gallery and the Item that opens it', async () => {
  await saveCopy(run, 'liz@example.com', fixedPages.categories)
  const { site } = (await newest())!
  expect(ids(site.project)).not.toContain('p-harbor')
  expect(ids(site.gallery_entry)).not.toContain('g-harbor-1')
  expect(ids(site.piece)).not.toContain('puppets-harbor')
  expect(site.placement.filter((p) => p.piece_id === 'puppets-harbor')).toEqual([])
})

test.each([
  ['a title picture', `UPDATE project SET title_media_id = NULL WHERE id = 'p-boats'`],
  ['a Description picture', `UPDATE project SET description_media_id = NULL WHERE id = 'p-boats'`],
  ['the Description’s words', `UPDATE project SET description_text = ' ' || char(10) WHERE id = 'p-boats'`],
  ['anything in its Gallery', `DELETE FROM gallery_entry WHERE project_id = 'p-boats'`],
])('a Project without %s is Unfinished', async (_, sql) => {
  await run([{ sql }])
  await saveCopy(run, 'liz@example.com', fixedPages.categories)
  expect(ids((await newest())!.site.project)).toEqual(['p-garden', 'p-moth'])
})

test('a copy names only the files it shows', async () => {
  await run([{ sql: `INSERT INTO media (id, file, width, height) VALUES ('unused', 'unused.png', 10, 10)` }])
  await saveCopy(run, 'liz@example.com', fixedPages.categories)
  expect(ids((await newest())!.site.media)).toEqual([
    'boats', 'garden', 'garden-tall', 'garden-wide', 'label-boats', 'label-garden', 'label-moth', 'label-puppets', 'moon',
    'moth', 'moth-film', 'pink-pin', 'polaroid', 'star', 'star-phone', 'words-phone', 'words-wide',
  ])
})

test.each([
  ['an Item missing from the phone', `DELETE FROM placement WHERE piece_id = 'home-moth' AND arrangement = 'phone'`, 'home-moth (home)'],
  [
    'a star in both Arrangements',
    `INSERT INTO placement (piece_id, arrangement, x, y, width, stack) VALUES ('home-star-phone', 'desktop', 1, 1, 1, 1)`,
    'home-star-phone (home)',
  ],
  ['a video pinned to a Board', `UPDATE piece SET media_id = 'moth-film' WHERE id = 'home-moon'`, 'home-moon (home) shows a video'],
  ['a video as a Pin', `UPDATE piece SET pin_media_id = 'moth-film' WHERE id = 'home-moon'`, 'home-moon (home) shows a video'],
  ['a video on the phone only', `UPDATE placement SET media_id = 'moth-film' WHERE piece_id = 'home-moon'`, 'home-moon (home) shows a video'],
  ['a video as a title picture', `UPDATE project SET title_media_id = 'moth-film' WHERE id = 'p-boats'`, 'Paper Boats has a video'],
  ['a piece on no Board', `UPDATE piece SET board = 'attic' WHERE id = 'home-moon'`, 'home-moon (attic) is on a Board that does not exist'],
  ['a Label to no Board', `UPDATE piece SET link_board = 'attic' WHERE id = 'home-label'`, 'home-label (home) opens a Board that does not exist'],
  ['a Project in no Category', `UPDATE project SET category = 'attic' WHERE id = 'p-boats'`, 'Paper Boats is in a Category that does not exist'],
])('%s stops the copy, and nothing is saved', async (_, sql, named) => {
  await run([
    { sql },
    { sql: `INSERT INTO removal (id, kind, name, removed_by, contents) VALUES ('r1', 'piece', 'A boat', 'liz', '{}')` },
  ])
  expect(await saveCopy(run, 'liz@example.com', fixedPages.categories)).toEqual({ refused: expect.stringContaining(named) as string })
  expect(await newest()).toBeUndefined()
  expect(await run([{ sql: 'SELECT off_site_at FROM removal' }])).toEqual([[{ off_site_at: null }]])
})

test('an Unfinished Project may have anything wrong with it', async () => {
  await run([{ sql: `UPDATE project SET category = 'attic' WHERE id = 'p-harbor'` }])
  await expect(saveCopy(run, 'liz@example.com', fixedPages.categories)).resolves.toMatchObject({ number: expect.any(Number) as number })
})

test('the 30 days of a removal count from the first copy without it', async () => {
  await run([
    { sql: `INSERT INTO removal (id, kind, name, removed_by, contents) VALUES ('new', 'piece', 'A boat', 'liz', '{}')` },
    {
      sql: `INSERT INTO removal (id, kind, name, removed_by, contents, off_site_at)
        VALUES ('old', 'piece', 'A star', 'liz', '{}', '2026-12-01 09:00:00')`,
    },
  ])
  await saveCopy(run, 'liz@example.com', fixedPages.categories)
  const [rows] = await run([{ sql: 'SELECT id, off_site_at FROM removal ORDER BY id' }])
  expect(rows).toEqual([
    { id: 'new', off_site_at: expect.stringMatching(/^\d{4}-\d\d-\d\d /) as string },
    { id: 'old', off_site_at: '2026-12-01 09:00:00' },
  ])
})

test('a withdrawn copy is passed over for the one before it', async () => {
  for (const number of [1, 2]) {
    expect(await saveCopy(run, 'liz@example.com', fixedPages.categories)).toEqual({ number })
  }
  await run([{ sql: `UPDATE published SET withdrawn_at = datetime('now') WHERE number = 2` }])
  expect((await newest())?.number).toBe(1)
})

test.each([
  ['an Item without a Pin', `INSERT INTO piece (id, board, kind, media_id) VALUES ('x', 'home', 'item', 'moon')`],
  ['half a Pin', `UPDATE piece SET pin_y = NULL WHERE id = 'home-moon'`],
  ['a Pin on a Label', `UPDATE piece SET pin_media_id = 'pink-pin', pin_x = 0, pin_y = 0, pin_width = 1, pin_rotation = 0 WHERE id = 'home-label'`],
  ['a piece that opens two things', `UPDATE piece SET link_url = 'https://example.com' WHERE id = 'home-label'`],
  ['a third Arrangement', `INSERT INTO placement (piece_id, arrangement, x, y, width, stack) VALUES ('home-moon', 'tablet', 1, 1, 1, 1)`],
  ['an address with a space in it', `UPDATE project SET slug = 'paper boats' WHERE id = 'p-boats'`],
  ['two Projects at one address', `UPDATE project SET slug = 'paper-boats' WHERE id = 'p-moth'`],
])('the Draft refuses %s', async (_, sql) => {
  await expect(run([{ sql }])).rejects.toThrow(/constraint/i)
})

test('saving a copy counts as a change to the Draft', async () => {
  await saveCopy(run, 'liz@example.com', fixedPages.categories)
  expect(await run([{ sql: 'SELECT version FROM draft' }])).toEqual([[{ version: 1 }]])
})

test('nothing is saved from a Draft that has changed since it was read', async () => {
  expect(await saveCopy(run, 'liz@example.com', fixedPages.categories, { version: 3 }))
    .toEqual({ refused: expect.stringContaining('has just changed') as string })
  expect(await newest()).toBeUndefined()
  await expect(saveCopy(run, 'liz@example.com', fixedPages.categories, { version: 0 })).resolves.toEqual({ number: 1 })
})

test('of two people saving what they read, one is turned away', async () => {
  const both = await Promise.all([
    saveCopy(run, 'liz@example.com', fixedPages.categories, { version: 0 }),
    saveCopy(run, 'dev@example.com', fixedPages.categories, { version: 0 }),
  ])
  expect(both.filter((one) => 'refused' in one)).toHaveLength(1)
  expect(await run([{ sql: 'SELECT count(*) AS n FROM published' }])).toEqual([[{ n: 1 }]])
})
