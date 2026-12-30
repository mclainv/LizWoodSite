import { beforeAll, beforeEach, expect, test } from 'vitest'
import { loadTestSite, migrate, rows, run } from '../../test-site/database.ts'
import { fixedPages } from '../../test-site/fixed-pages.ts'
import type { DraftRows } from '../../build/draft-rows.ts'
import { applyEdits, undoOf } from '../editor/apply-edits.ts'
import type { Edits } from '../editor/edits.ts'
import type { Draft } from '../editor/what-changed.ts'
import { DRAFT_JSON } from './draft-tables.ts'
import { remove } from './removal.ts'
import { saveCopy } from './save-copy.ts'
import { saveEdits } from './save-edits.ts'

beforeAll(migrate)
beforeEach(loadTestSite)

const save = (edits: Edits, live: number | null = null) => saveEdits(run, edits, { categories: fixedPages.categories, live })
const publish = () => saveCopy(run, 'liz@example.com', fixedPages.categories)
const version = async () => (await rows('SELECT version FROM draft'))[0]?.version
const spot = async (piece: string, arrangement: string) =>
  (await rows('SELECT x, y, width, rotation, stack, waiting FROM placement WHERE piece_id = ?1 AND arrangement = ?2', piece, arrangement))[0]

test('a moved piece moves in one Arrangement, and nothing else about it changes', async () => {
  const saved = await save({ change: { placement: [{ piece_id: 'puppets-boats', arrangement: 'phone', x: 150.25, y: 880, waiting: 0 }] } })
  expect(saved).toEqual({ version: 1, gone: [] })
  expect(await spot('puppets-boats', 'phone')).toEqual({ x: 150.25, y: 880, width: 230, rotation: 0, stack: 3, waiting: 0 })
  expect(await spot('puppets-boats', 'desktop')).toEqual({ x: 1150, y: 400, width: 340, rotation: 0, stack: 3, waiting: 0 })
})

// The page shows a change before it is saved, so both must come to the same Draft.
test('the page works out the same Draft as is stored, and the same undo', async () => {
  const read = async () => JSON.parse(String((await rows(`SELECT ${DRAFT_JSON} AS draft`))[0]?.draft)) as Draft
  const edits: Edits = {
    change: {
      placement: [
        { piece_id: 'home-moth', arrangement: 'desktop', x: 1, stack: 9.5 },
        { piece_id: 'home-moth', arrangement: 'desktop', x: 2 },
        { piece_id: 'puppets-boats', arrangement: 'phone', rotation: -4, waiting: 0 },
      ],
      piece: [{ id: 'home-moth', link_project_id: null, link_board: 'about', pin_width: 21.5 }],
      project: [{ id: 'p-boats', name: 'Tin Boats' }],
      gallery_entry: [{ id: 'g-boats-1', alt: '' }],
    },
  }
  const before = await read()
  await save(edits)
  const after = await read()
  expect(applyEdits(before, edits)).toEqual(after)
  await save(undoOf(before, edits))
  expect(await read()).toEqual(before)
})

test('whatever kind of thing it is, only the columns sent change', async () => {
  await save({
    change: {
      piece: [{ id: 'home-moth', pin_x: 0.4, pin_rotation: 12 }, { id: 'home-label', alt: 'Puppets' }],
      project: [{ id: 'p-boats', name: 'Tin Boats' }],
      gallery_entry: [{ id: 'g-garden-3', position: 0.5 }],
    },
  })
  expect(await rows(`SELECT alt, link_project_id, pin_media_id, pin_x, pin_y, pin_width, pin_rotation FROM piece WHERE id = 'home-moth'`))
    .toEqual([{ alt: 'Paper moths', link_project_id: 'p-moth', pin_media_id: 'pink-pin', pin_x: 0.4, pin_y: 0.05, pin_width: 40, pin_rotation: 12 }])
  expect(await rows(`SELECT alt, link_board FROM piece WHERE id = 'home-label'`)).toEqual([{ alt: 'Puppets', link_board: 'puppets' }])
  expect(await rows(`SELECT name, slug, title_media_id FROM project WHERE id = 'p-boats'`))
    .toEqual([{ name: 'Tin Boats', slug: 'paper-boats', title_media_id: 'label-boats' }]) // renaming leaves the address alone
  expect(await rows(`SELECT id, alt FROM gallery_entry WHERE project_id = 'p-garden' ORDER BY position`))
    .toEqual([{ id: 'g-garden-3', alt: 'A garden gate' }, { id: 'g-garden-1', alt: 'A garden at night' }, { id: 'g-garden-2', alt: 'A garden wall' }])
})

test('a link can be taken away, or changed for one of another sort', async () => {
  const none = { link_project_id: null, link_board: null, link_url: null }
  await save({ change: { piece: [{ id: 'home-moth', ...none }, { id: 'home-label', ...none, link_url: 'https://example.com/shop' }] } })
  expect(await rows(`SELECT id, link_project_id, link_board, link_url FROM piece WHERE id IN ('home-moth', 'home-label') ORDER BY id`)).toEqual([
    { id: 'home-label', ...none, link_url: 'https://example.com/shop' },
    { id: 'home-moth', ...none },
  ])
})

test('a piece someone else has just removed is reported, and the rest saved', async () => {
  const saved = await save({
    change: {
      piece: [{ id: 'home-sun', alt: 'A sun' }],
      placement: [
        { piece_id: 'home-sun', arrangement: 'desktop', x: 1 },
        { piece_id: 'home-moon', arrangement: 'desktop', x: 600 },
      ],
    },
  })
  expect(saved).toEqual({ version: 1, gone: ['home-sun'] })
  expect(await spot('home-moon', 'desktop')).toMatchObject({ x: 600, y: 470 })
})

test('of two changes to the same thing, the later wins, column by column', async () => {
  const moon = { piece_id: 'home-moon', arrangement: 'desktop' } as const
  await save({ change: { placement: [{ ...moon, x: 500, y: 300 }, { ...moon, rotation: 30 }, { ...moon, x: 510 }] } })
  expect(await spot('home-moon', 'desktop')).toMatchObject({ x: 510, y: 300, rotation: 30 })
})

test('if any of it can’t be saved, none of it is', async () => {
  const moon = { piece_id: 'home-moon', arrangement: 'desktop', x: 600 } as const
  await expect(save({ change: { placement: [moon], piece: [{ id: 'home-label', pin_x: 0.5 }] } })).rejects.toThrow('CHECK') // a Label has no Pin
  expect(await spot('home-moon', 'desktop')).toMatchObject({ x: 560 })
  expect(await version()).toBe(0)
})

type PieceRow = DraftRows['piece'][number]
type PlacementRow = DraftRows['placement'][number]
const star: PieceRow = {
  id: 'new-star', board: 'home', kind: 'decoration', media_id: 'star', alt: '',
  link_project_id: null, link_board: null, link_url: null,
  pin_media_id: null, pin_x: null, pin_y: null, pin_width: null, pin_rotation: null,
}
const item: PieceRow = {
  ...star, id: 'new-item', kind: 'item', media_id: 'boats', alt: 'Boats in a row', link_project_id: 'p-boats',
  pin_media_id: 'pink-pin', pin_x: 0.5, pin_y: 0.02, pin_width: 26, pin_rotation: 0,
}
const at = (piece_id: string, arrangement: PlacementRow['arrangement'], waiting: 0 | 1 = 0): PlacementRow => ({
  piece_id, arrangement, x: 200, y: 300, width: 150, rotation: -3, stack: 9, waiting, media_id: null,
})

test('a new Item is on both Arrangements, waiting in the one it was not placed in', async () => {
  await save({ add: { piece: [item], placement: [at('new-item', 'phone'), at('new-item', 'desktop', 1)] } })
  expect(await rows(`SELECT * FROM piece WHERE id = 'new-item'`)).toEqual([item])
  expect(await spot('new-item', 'phone')).toEqual({ x: 200, y: 300, width: 150, rotation: -3, stack: 9, waiting: 0 })
  expect(await spot('new-item', 'desktop')).toMatchObject({ waiting: 1 })
})

test('a star is on one Arrangement, and can be moved in the save that adds it', async () => {
  const saved = await save({
    add: { piece: [star], placement: [at('new-star', 'desktop')] },
    change: { placement: [{ piece_id: 'new-star', arrangement: 'desktop', x: 900 }] },
  })
  expect(saved).toEqual({ version: 1, gone: [] })
  expect(await rows(`SELECT arrangement, x FROM placement WHERE piece_id = 'new-star'`)).toEqual([{ arrangement: 'desktop', x: 900 }])
})

test('pictures and videos are added to a Gallery', async () => {
  await save({
    add: {
      gallery_entry: [
        { id: 'new-1', project_id: 'p-boats', media_id: 'garden', alt: '', position: 2 },
        { id: 'new-2', project_id: 'p-boats', media_id: 'moth-film', alt: 'A film', position: 3 },
      ],
    },
  })
  expect(await rows(`SELECT id, media_id FROM gallery_entry WHERE project_id = 'p-boats' ORDER BY position`))
    .toEqual([{ id: 'g-boats-1', media_id: 'boats' }, { id: 'new-1', media_id: 'garden' }, { id: 'new-2', media_id: 'moth-film' }])
})

// The answer to a save can be lost on the way, and then the Editor sends it again.
test('the same edits saved twice leave the Draft as once', async () => {
  const edits: Edits = {
    add: { piece: [item], placement: [at('new-item', 'phone'), at('new-item', 'desktop', 1)] },
    change: { piece: [{ id: 'new-item', alt: 'Two boats' }] },
  }
  await save(edits)
  expect(await save(edits)).toEqual({ version: 2, gone: [] })
  expect(await rows(`SELECT alt FROM piece WHERE id = 'new-item'`)).toEqual([{ alt: 'Two boats' }])
  expect(await rows(`SELECT count(*) AS n FROM placement WHERE piece_id = 'new-item'`)).toEqual([{ n: 2 }])
})

// The tables take all of these.
test.each([
  ['an Item missing from the phone', { piece: [item], placement: [at('new-item', 'desktop')] }, 'both Arrangements'],
  ['a star on both', { piece: [star], placement: [at('new-star', 'desktop'), at('new-star', 'phone')] }, 'one Arrangement'],
  ['a star on neither', { piece: [star] }, 'one Arrangement'],
  ['a second place for a star that is there', { placement: [at('home-star-phone', 'desktop')] }, 'home-star-phone'],
  ['a piece on a Board that does not exist', { piece: [{ ...star, board: 'sculpture' }], placement: [at('new-star', 'desktop')] }, 'sculpture'],
] satisfies [string, Edits['add'], string][])('%s is not added', async (_, add, why) => {
  await expect(save({ add })).rejects.toThrow(why)
  expect(await version()).toBe(0)
})

test('nothing can be made to open a Board that does not exist', async () => {
  await expect(save({ change: { piece: [{ id: 'home-label', link_board: 'sculpture' }] } })).rejects.toThrow('sculpture')
})

const NO_PICTURE = 'has to keep its title picture and its Description'
test.each([
  ['its title picture', { title_media_id: null }],
  ['its Description’s picture', { description_media_id: null }],
  ['its Description’s words', { description_text: ' \n' }],
])('a Project on the site can’t lose %s', async (_, lost) => {
  await publish()
  const edits: Edits = { change: { project: [{ id: 'p-boats', ...lost }], piece: [{ id: 'home-moon', alt: 'Moon' }] } }
  expect(await save(edits, 1)).toEqual({ refused: expect.stringContaining(`Paper Boats is on the site, so it ${NO_PICTURE}`) })
  expect(await save(edits, null)).toHaveProperty('refused') // the copy that has it is still on its way
  expect(await version()).toBe(1)
  expect(await rows(`SELECT alt FROM piece WHERE id = 'home-moon'`)).toEqual([{ alt: 'A paper moon' }])
})

test('they can be swapped for others', async () => {
  await publish()
  const swapped = { title_media_id: 'label-moth', description_media_id: 'words-phone', description_text: 'Other words.' }
  expect(await save({ change: { project: [{ id: 'p-boats', ...swapped }] } }, 1)).toEqual({ version: 2, gone: [] })
  expect(await rows(`SELECT title_media_id, description_media_id, description_text FROM project WHERE id = 'p-boats'`)).toEqual([swapped])
})

test('a Project not yet on the site can lose them', async () => {
  await publish()
  await save({ change: { project: [{ id: 'p-harbor', title_media_id: 'label-boats' }] } }, 1)
  expect(await save({ change: { project: [{ id: 'p-harbor', title_media_id: null }] } }, 1)).toEqual({ version: 3, gone: [] })
})

// Someone else may remove a Project while the Editor still shows it.
test.each([
  ['a new Item that opens it', { add: { piece: [item], placement: [at('new-item', 'phone'), at('new-item', 'desktop')] } }],
  ['a piece made to open it', { change: { piece: [{ id: 'home-moon', link_project_id: 'p-boats' }] } }],
  ['a picture for its Gallery', { add: { gallery_entry: [{ id: 'new-1', project_id: 'p-boats', media_id: 'garden', alt: '', position: 2 }] } }],
] satisfies [string, Edits][])('once a Project is removed, %s is refused', async (_, edits) => {
  await remove(run, { kind: 'project', id: 'p-boats', by: 'liz', live: null })
  expect(await save(edits)).toEqual({ refused: expect.stringContaining('has been removed') })
  expect(await version()).toBe(1)
})

test.each([
  ['a piece', { add: { piece: [{ ...star, media_id: 'moth-film' }], placement: [at('new-star', 'desktop')] } }],
  ['a title picture', { change: { project: [{ id: 'p-boats', title_media_id: 'moth-film' }] } }],
] satisfies [string, Edits][])('a video is refused as %s', async (_, edits) => {
  expect(await save(edits)).toEqual({ refused: expect.stringContaining('A video can only go in a Gallery') })
  expect(await version()).toBe(0)
})
