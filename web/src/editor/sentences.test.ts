import { expect, test } from 'vitest'
import { keptFor, sentences } from './sentences.ts'
import type { Changes } from './what-changed.ts'

const categories = [{ slug: 'music', title: 'Music' }]
const nothing: Changes = { boards: [], projects: [], warnings: { waiting: [], unfinished: [], noText: [] }, problems: [] }

test('changes are told by Board and by Project', () => {
  const { changes } = sentences(
    {
      ...nothing,
      boards: [
        { board: 'music', moved: { count: 3, on: 'both' }, changed: 0, added: 1, removed: 0 },
        { board: 'home', moved: { count: 1, on: 'phone' }, changed: 2, added: 0, removed: 4 },
      ],
      projects: [{ id: 'p-boats', name: 'Tin Boats', what: ['renamed', 'address', 'gallery'], address: '/music/tin-boats', was: 'Boats' }],
    },
    categories,
  )
  expect(changes).toEqual([
    'Music: 3 moved, 1 added',
    'Home: 1 moved on the phone, 2 changed, 4 removed',
    'Project Tin Boats: renamed from Boats, new address /music/tin-boats, Gallery changed',
  ])
})

test('warnings and problems are told in the glossary’s words', () => {
  const { warnings, problems } = sentences(
    {
      ...nothing,
      warnings: {
        waiting: [{ board: 'music', arrangement: 'phone', count: 2 }],
        unfinished: [{ name: 'Glass Harbor', lacks: ['title', 'description words', 'gallery'] }],
        noText: [{ board: 'about', count: 1 }, { project: 'Boats', count: 3 }],
      },
      problems: [
        { who: { piece: 'x1', alt: '', board: 'home' }, what: 'missing' },
        { who: { project: 'Boats' }, what: 'category' },
      ],
    },
    categories,
  )
  expect(warnings).toEqual([
    'Music: 2 Waiting on the phone',
    'Glass Harbor is Unfinished and stays in the Draft. It needs a title picture, the words of its Description and something in its Gallery.',
    'About: 1 without text for screen readers',
    'Boats’s Gallery: 3 without text for screen readers',
  ])
  expect(problems).toEqual(['“x1” on Home is missing from an Arrangement.', 'Boats is in a Category that does not exist.'])
})

test.each([
  [null, 'kept until 30 days after it is published'],
  ['2026-12-28 10:00:00', '30 days left'],
  ['2026-11-29 10:00:00', '1 day left'],
  ['2026-11-28 10:00:00', 'goes today'],
])('a removal off the site since %s: %s', (since, told) => {
  expect(keptFor(since, new Date('2026-12-28T10:00:00Z'))).toBe(told)
})
