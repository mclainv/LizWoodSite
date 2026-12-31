import { expect, test } from 'vitest'
import { sentences } from './sentences.ts'
import type { Changes } from './what-changed.ts'

const categories = [{ slug: 'music', title: 'Music' }]
const nothing: Changes = { boards: [], projects: [], warnings: { waiting: [], unfinished: [], noText: [] }, problems: [] }
const said = (found: Partial<Omit<Changes, 'warnings'>> & { warnings?: Partial<Changes['warnings']> }) =>
  sentences({ ...nothing, ...found, warnings: { ...nothing.warnings, ...found.warnings } }, categories)

test('changes are told by Board and by Project, and each leads to its place', () => {
  const at = { address: '/music/boats', was: null }
  expect(
    said({
      boards: [
        { board: 'music', moved: { count: 3, on: 'both' }, changed: 0, added: 1, removed: 0 },
        { board: 'home', moved: { count: 1, on: 'phone' }, changed: 2, added: 0, removed: 4 },
        { board: 'about', moved: { count: 2, on: 'desktop' }, changed: 0, added: 0, removed: 0 },
      ],
      projects: [
        { id: 'p-boats', name: 'Tin Boats', what: ['renamed', 'address', 'gallery'], address: '/music/tin-boats', was: 'Boats' },
        { ...at, id: 'p-moth', name: 'Moth Parade', what: ['removed'] },
      ],
    }).changes,
  ).toEqual([
    { title: 'Music Board', text: '3 moved, 1 added', to: { board: 'music' } },
    { title: 'Home Board', text: '1 moved in the phone view, 2 changed, 4 removed', to: { board: 'home' } },
    { title: 'About Board', text: '2 moved in the computer view', to: { board: 'about' } },
    { title: 'Tin Boats', text: 'Project, renamed from Boats, new address /music/tin-boats, Gallery changed', to: { project: 'p-boats' } },
    { title: 'Moth Parade', text: 'Project, removed', to: { page: 'removed' } },
  ])
})

test('an Unfinished Project says what it still needs', () => {
  expect(said({ warnings: { unfinished: [{ id: 'p-harbor', name: 'Glass Harbor', lacks: ['title', 'description words', 'gallery'] }] } }).staying).toEqual([
    {
      title: 'Glass Harbor',
      text: 'Still needs a title picture, the words of its Description and something in its Gallery',
      to: { project: 'p-harbor' },
    },
  ])
})

const boat = { id: 'boat', kind: 'item', alt: 'Paper boats' } as const
const label = { id: 'label', kind: 'label', alt: ' ' } as const

test('what is Waiting is named, or counted when there is more of it, and the first is picked', () => {
  expect(
    said({
      warnings: {
        waiting: [
          { board: 'music', arrangement: 'phone', pieces: [boat] },
          { board: 'home', arrangement: 'desktop', pieces: [label, boat] },
        ],
      },
    }).look,
  ).toEqual([
    {
      title: 'Not placed in the phone view of Music',
      text: 'Paper boats. Until you move it, visitors see it where the site put it.',
      to: { board: 'music' }, pick: { board: 'music', id: 'boat', in: 'phone' },
    },
    {
      title: '2 not placed in the computer view of Home',
      text: 'Until you move them on a computer, visitors see them where the site put them.',
      to: { board: 'home' }, pick: { board: 'home', id: 'label', in: 'desktop' },
    },
  ])
})

test('what has no words for screen readers opens where they are typed', () => {
  expect(
    said({
      warnings: {
        noText: [
          { board: 'music', pieces: [label] },
          { board: 'home', pieces: [boat, label] },
          { project: 'p-boats', name: 'Boats', count: 1 },
          { project: 'p-moth', name: 'Moth Parade', count: 3 },
        ],
      },
    }).look,
  ).toEqual([
    {
      title: 'No description', text: 'Label on Music. Screen readers will skip it.',
      to: { board: 'music' }, pick: { board: 'music', id: 'label', in: 'desktop', tool: 'words' },
    },
    {
      title: '2 without a description', text: 'On Home. Screen readers will skip them.',
      to: { board: 'home' }, pick: { board: 'home', id: 'boat', in: 'desktop', tool: 'words' },
    },
    { title: 'No description', text: 'In the Gallery of Boats. Screen readers will skip it.', to: { project: 'p-boats' } },
    { title: '3 without a description', text: 'In the Gallery of Moth Parade. Screen readers will skip them.', to: { project: 'p-moth' } },
  ])
})

test('what only the developer can fix is named', () => {
  expect(
    said({
      problems: [
        { who: { piece: 'x1', alt: '', board: 'home' }, what: 'missing' },
        { who: { project: 'Boats' }, what: 'category' },
      ],
    }).problems,
  ).toEqual(['“x1” on Home is missing from an Arrangement.', 'Boats is in a Category that does not exist.'])
})
