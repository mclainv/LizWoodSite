import { expect, test } from 'vitest'
import { draft as rows } from '../../test-site/draft.ts'
import type { PublishedCopy } from '../content/published-copy.ts'
import type { Removable, Removal } from '../server/removal.ts'
import { tellOf } from './removed.ts'
import { rowsOf, without } from './rows.ts'
import { publishable, type Draft } from './what-changed.ts'

const start: Draft = { shape: 1, ...rows }
const live = { number: 1, site: publishable(start) as PublishedCopy }
const boards = [{ slug: 'home', title: 'Home' }, { slug: 'puppets', title: 'Shadow Puppets' }, { slug: 'about', title: 'About' }]
const NOW = new Date('2026-12-28T10:00:00Z')

/** Removes these in turn, and tells of each, the last first. */
function told(things: [Removable, string][], { from = start, off_site_at = null }: { from?: Draft; off_site_at?: string | null } = {}) {
  let draft = from
  let removed: Removal[] = []
  for (const [kind, id] of things) {
    removed = [{ id: `r-${id}`, kind, off_site_at, rows: rowsOf(draft, kind, id) }, ...removed]
    draft = without(draft, kind, id)
  }
  return removed.map((one) => tellOf(one, { draft, live, removed }, boards, NOW))
}

test.each([
  ['piece', 'home-moon', 'A paper moon', 'Picture on Home', 'moon'],
  ['piece', 'puppets-label', 'Moth Parade', 'Label on Shadow Puppets', 'label-moth'],
  ['piece', 'home-star-phone', 'Star or arrow', 'On Home', 'star-phone'],
  ['gallery_entry', 'g-moth-1', 'Moths crossing a lamp', 'In the Gallery of Moth Parade', 'moth-film'],
  // Its first picture, not the video before it.
  ['project', 'p-moth', 'Moth Parade', 'Project in Shadow Puppets, with 3 on the Boards', 'moth'],
  ['project', 'p-harbor', 'Glass Harbor', 'Project in Shadow Puppets, with 1 on the Boards', 'boats'],
] as const)('a removed %s, %s, is told by name, place and picture', (kind, id, name, what, face) => {
  const [one] = told([[kind, id]])
  expect(one).toMatchObject({ name, what, first: undefined })
  expect(one!.face?.id).toBe(face)
})

test('without a description it is told by what it is', () => {
  const from = {
    ...start,
    piece: start.piece.map((p) => ({ ...p, alt: '' })),
    gallery_entry: start.gallery_entry.map((e) => ({ ...e, alt: ' ' })),
  }
  expect(told([['piece', 'home-moon'], ['gallery_entry', 'g-moth-1'], ['gallery_entry', 'g-moth-2']], { from }).map(({ name, what }) => [name, what])).toEqual([
    ['Picture without a description', 'In the Gallery of Moth Parade'],
    ['Video without a description', 'In the Gallery of Moth Parade'],
    ['Picture without a description', 'On Home'],
  ])
})

test('how long it stays counts from the publish that took it off the site', () => {
  const when = (id: string, off_site_at: string | null) => told([['piece', id]], { off_site_at })[0]!.when
  expect(when('home-moon', null)).toBe('Still on the live site until you publish')
  expect(when('puppets-harbor', null)).toBe('Not on the live site')
  expect(when('home-moon', '2026-12-28 09:00:00')).toBe('Deleted for good on 27 January')
  expect(when('home-moon', '2026-11-29 09:00:00')).toBe('Deleted for good on 29 December')
  // The daily job has yet to come by.
  expect(when('home-moon', '2026-11-28 09:00:00')).toBe('Deleted for good today')
})

test('what belongs to a removed Project waits for it to be back', () => {
  const things: [Removable, string][] = [['piece', 'home-moth'], ['gallery_entry', 'g-moth-2'], ['project', 'p-moth']]
  expect(told(things).map(({ what, first }) => [what, first])).toEqual([
    ['Project in Shadow Puppets, with 2 on the Boards', undefined],
    ['In the Gallery of Moth Parade', 'Put back Moth Parade first'],
    ['Picture on Home', 'Put back Moth Parade first'],
  ])
})

test('what belonged to a Project that is gone for good cannot come back', () => {
  const removed: Removal[] = [{ id: 'r', kind: 'gallery_entry', off_site_at: null, rows: rowsOf(start, 'gallery_entry', 'g-moth-2') }]
  const draft = without(start, 'project', 'p-moth')
  expect(tellOf(removed[0]!, { draft, live, removed }, boards, NOW)).toMatchObject({
    what: 'From a Gallery',
    first: 'Its Project is gone for good',
  })
})
