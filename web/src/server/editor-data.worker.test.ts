import { beforeAll, beforeEach, expect, test } from 'vitest'
import { loadTestSite, migrate, run } from '../../test-site/database.ts'
import { fixedPages } from '../../test-site/fixed-pages.ts'
import { whatChanged } from '../editor/what-changed.ts'
import { editorData, type EditorData } from './editor-data.ts'
import { remove } from './removal.ts'
import { saveCopy } from './save-copy.ts'

beforeAll(migrate)
beforeEach(loadTestSite)

const NOW = new Date('2026-12-28T10:00:00Z')
const read = async (live: number | null) =>
  JSON.parse(await editorData(run, { email: 'liz"@example.com', live, canBuild: false, now: NOW })) as EditorData
const save = () => saveCopy(run, 'liz@example.com', fixedPages.categories)

test('the Draft comes with its version and what the Unfinished Projects hold', async () => {
  const data = await read(null)
  expect(data).toMatchObject({ email: 'liz"@example.com', version: 0, live: null, removed: [], canBuild: false })
  expect(data.progress).toEqual({ state: 'live', number: null, live: null, onItsWay: false })
  expect(data.draft.project.map((p) => p.id)).toEqual(['p-boats', 'p-garden', 'p-harbor', 'p-moth'])
  expect(data.draft.piece.map((p) => p.id)).toContain('puppets-harbor')
  expect(data.draft.gallery_entry.map((e) => e.id)).toContain('g-harbor-1')
  expect(data.draft.media.map((m) => m.id)).toHaveLength(17)
})

test('the ready-made files come with it, used or not, and never become part of a copy', async () => {
  await run([
    { sql: `UPDATE media SET ready = 'pin' WHERE id = 'pink-pin'` },
    { sql: `INSERT INTO media (id, file, width, height, ready) VALUES ('tape', 'pins/tape.png', 30, 10, 'pin')` },
  ])
  const { ready, draft } = await read(null)
  expect(ready).toEqual([
    { id: 'pink-pin', file: 'pins/pink-pin.png', kind: 'image', width: 16, height: 16, ready: 'pin' },
    { id: 'tape', file: 'pins/tape.png', kind: 'image', width: 30, height: 10, ready: 'pin' },
  ])
  expect(draft.media.map((m) => m.id)).not.toContain('tape')
  await save()
  expect((await read(1)).live?.site.media.find((m) => m.id === 'pink-pin')).toEqual({
    id: 'pink-pin', file: 'pins/pink-pin.png', kind: 'image', width: 16, height: 16,
  })
})

test('the live copy comes with it, not just the newest, and how that one is doing', async () => {
  await save()
  await run([{ sql: `UPDATE piece SET alt = 'second' WHERE id = 'home-moon'` }])
  await save()
  const data = await read(1)
  expect(data.live?.number).toBe(1)
  expect(data.live?.site.piece.find((p) => p.id === 'home-moon')?.alt).toBe('A paper moon')
  expect(data.live?.site.project.map((p) => p.id)).toEqual(['p-boats', 'p-garden', 'p-moth'])
  expect(data.progress).toEqual({ state: 'waiting', number: 2, live: 1, onItsWay: false })
})

test('Recently removed lists the newest first, each with all it took and the files that shows', async () => {
  const { draft } = await read(null)
  const its = <Row>(rows: Row[], is: (row: Row) => boolean) => rows.filter(is)
  await remove(run, { kind: 'piece', id: 'home-moon', removal: 'r-1', by: 'liz', live: null })
  await run([{ sql: `UPDATE removal SET off_site_at = '2026-12-01 09:00:00'` }])
  await remove(run, { kind: 'project', id: 'p-boats', removal: 'r-2', by: 'liz', live: null })
  const { removed, version } = await read(null)
  expect(version).toBe(2)
  expect(removed).toEqual([
    {
      id: 'r-2', kind: 'project', off_site_at: null,
      rows: {
        project: its(draft.project, ({ id }) => id === 'p-boats'),
        gallery_entry: its(draft.gallery_entry, ({ project_id }) => project_id === 'p-boats'),
        forward: [],
        piece: its(draft.piece, ({ link_project_id }) => link_project_id === 'p-boats'),
        placement: its(draft.placement, ({ piece_id }) => piece_id === 'puppets-boats'),
        media: its(draft.media, ({ id }) => ['boats', 'label-boats', 'pink-pin', 'words-wide'].includes(id)),
      },
    },
    {
      id: 'r-1', kind: 'piece', off_site_at: '2026-12-01 09:00:00',
      rows: {
        piece: its(draft.piece, ({ id }) => id === 'home-moon'),
        placement: its(draft.placement, ({ piece_id }) => piece_id === 'home-moon'),
        media: its(draft.media, ({ id }) => ['moon', 'pink-pin'].includes(id)),
      },
    },
  ])
})

// The page and the database each know what is Unfinished, and must agree.
test.each([
  ['as the test site is', `UPDATE draft SET version = 0`],
  ['with a Description of only spaces', `UPDATE project SET description_text = ' ' || char(9, 10, 13) WHERE id = 'p-boats'`],
  ['with a title picture missing', `UPDATE project SET title_media_id = NULL WHERE id = 'p-moth'`],
  ['with an empty Gallery', `DELETE FROM gallery_entry WHERE project_id = 'p-garden'`],
])('a Draft just saved as a copy has nothing left to publish, %s', async (_, sql) => {
  await run([{ sql }])
  await save()
  const { draft, live } = await read(1)
  const { boards, projects } = whatChanged(draft, live!.site, fixedPages.categories)
  expect({ boards, projects }).toEqual({ boards: [], projects: [] })
})
