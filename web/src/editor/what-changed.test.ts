import { expect, test } from 'vitest'
import { draft as testSite } from '../../test-site/draft.ts'
import { fixedPages } from '../../test-site/fixed-pages.ts'
import type { PublishedCopy } from '../content/published-copy.ts'
import { whatChanged, type Draft } from './what-changed.ts'

const draft = (): Draft => ({ shape: 1, ...structuredClone(testSite) })
// The test site as published: without Glass Harbor, which is Unfinished, and the Item that opens it.
const published = (): PublishedCopy => {
  const copy = draft()
  return {
    ...copy,
    project: copy.project.filter((p) => p.id !== 'p-harbor') as PublishedCopy['project'],
    gallery_entry: copy.gallery_entry.filter((e) => e.id !== 'g-harbor-1'),
    piece: copy.piece.filter((p) => p.id !== 'puppets-harbor'),
    placement: copy.placement.filter((p) => p.piece_id !== 'puppets-harbor'),
  }
}
const changes = (change: (d: Draft) => void = () => {}, live: PublishedCopy | null = published()) => {
  const d = draft()
  change(d)
  return whatChanged(d, live, fixedPages.categories)
}
const piece = (d: Draft, id: string) => d.piece.find((p) => p.id === id)!
const spot = (d: Draft, id: string, arrangement = 'desktop') =>
  d.placement.find((p) => p.piece_id === id && p.arrangement === arrangement)!
const project = (d: Draft, id: string) => d.project.find((p) => p.id === id)!
const none = { count: 0, on: 'both' }

test('nothing has changed in a Draft just published', () => {
  const { boards, projects, problems } = changes()
  expect({ boards, projects, problems }).toEqual({ boards: [], projects: [], problems: [] })
})

test('moves are counted by piece, and say which Arrangement', () => {
  const { boards } = changes((d) => {
    spot(d, 'home-moth', 'phone').x += 10
    spot(d, 'home-moon', 'phone').rotation = 0
    spot(d, 'puppets-moth').stack = 9
    spot(d, 'puppets-moth', 'phone').width = 1
    spot(d, 'puppets-boats', 'phone').waiting = 0 // placed where it already was
  })
  expect(boards).toEqual([
    { board: 'home', moved: { count: 2, on: 'phone' }, changed: 0, added: 0, removed: 0 },
    { board: 'puppets', moved: { count: 2, on: 'both' }, changed: 0, added: 0, removed: 0 },
  ])
})

test('pieces changed, added, removed and sent to another Board', () => {
  const { boards } = changes((d) => {
    piece(d, 'home-moon').alt = 'A moon'
    spot(d, 'about-words', 'phone').media_id = null
    d.piece.push({ ...piece(d, 'home-star-phone'), id: 'another-star' })
    d.piece = d.piece.filter((p) => p.id !== 'puppets-garden')
    piece(d, 'home-label').board = 'about'
  })
  expect(boards).toEqual([
    { board: 'home', moved: none, changed: 1, added: 1, removed: 1 },
    { board: 'puppets', moved: none, changed: 0, added: 0, removed: 1 },
    { board: 'about', moved: none, changed: 1, added: 1, removed: 0 },
  ])
})

test('Projects new, removed, renamed, moved, and with a changed Gallery or Description', () => {
  const { projects } = changes((d) => {
    Object.assign(project(d, 'p-boats'), { name: 'Tin Boats', slug: 'tin-boats' })
    project(d, 'p-garden').description_text = 'Other words.'
    project(d, 'p-garden').title_media_id = 'moon'
    d.gallery_entry.find((e) => e.id === 'g-moth-1')!.position = 3 // now second
    Object.assign(project(d, 'p-harbor'), { title_media_id: 'moon', description_media_id: 'moon', description_text: 'Lit.' })
  })
  expect(projects).toEqual([
    { id: 'p-harbor', name: 'Glass Harbor', what: ['new'], address: '/puppets/glass-harbor', was: null },
    { id: 'p-moth', name: 'Moth Parade', what: ['gallery'], address: '/puppets/moth-parade', was: null },
    { id: 'p-garden', name: "Night's Garden", what: ['title', 'description'], address: "/puppets/night's-garden", was: null },
    { id: 'p-boats', name: 'Tin Boats', what: ['renamed', 'address'], address: '/puppets/tin-boats', was: 'Paper Boats' },
  ])
  expect(changes((d) => void (d.project = d.project.filter((p) => p.id !== 'p-garden'))).projects)
    .toEqual([{ id: 'p-garden', name: "Night's Garden", what: ['removed'], address: "/puppets/night's-garden", was: null }])
})

test('a Gallery renumbered in the same order has not changed', () => {
  expect(changes((d) => d.gallery_entry.forEach((e) => (e.position *= 10))).projects).toEqual([])
})

test('a live Project that became Unfinished would leave the site, with what opens it', () => {
  const found = changes((d) => void (project(d, 'p-boats').title_media_id = null))
  expect(found.projects).toEqual([{ id: 'p-boats', name: 'Paper Boats', what: ['removed'], address: '/puppets/paper-boats', was: null }])
  expect(found.boards).toEqual([{ board: 'puppets', moved: none, changed: 0, added: 0, removed: 1 }])
})

test('warnings: Waiting, Unfinished, and missing text for screen readers but not on Decorations', () => {
  const { warnings } = changes((d) => {
    project(d, 'p-harbor').description_text = ' \n'
    piece(d, 'home-moon').alt = ''
    d.gallery_entry.find((e) => e.id === 'g-moth-2')!.alt = '  '
  })
  expect(warnings).toEqual({
    waiting: [{ board: 'puppets', arrangement: 'phone', pieces: [{ id: 'puppets-boats', kind: 'item', alt: 'Paper boats' }] }],
    unfinished: [{ id: 'p-harbor', name: 'Glass Harbor', lacks: ['title', 'description picture', 'description words'] }],
    noText: [
      { board: 'home', pieces: [{ id: 'home-moon', kind: 'item', alt: '' }] },
      { project: 'p-moth', name: 'Moth Parade', count: 1 },
    ],
  })
})

test('Unfinished Projects are listed by name', () => {
  const { warnings } = changes((d) => {
    d.project.push({ ...project(d, 'p-harbor'), id: 'a-first-by-id', slug: 'tin-birds', name: 'Tin Birds' })
    d.project.reverse()
  })
  expect(warnings.unfinished.map(({ name }) => name)).toEqual(['Glass Harbor', 'Tin Birds'])
})

test('what only the developer can fix is found', () => {
  const { problems } = changes((d) => {
    d.placement = d.placement.filter((p) => !(p.piece_id === 'home-moth' && p.arrangement === 'phone'))
    d.placement.push({ ...spot(d, 'home-star-phone', 'phone'), arrangement: 'desktop' })
    piece(d, 'home-moon').media_id = 'moth-film'
    piece(d, 'home-label').link_board = 'attic'
    piece(d, 'about-words').board = 'attic'
    project(d, 'p-boats').category = 'attic'
    project(d, 'p-garden').title_media_id = 'moth-film'
  })
  const at = (id: string, alt: string, board: string) => ({ piece: id, alt, board })
  expect(problems).toEqual([
    { who: at('home-moth', 'Paper moths', 'home'), what: 'missing' },
    { who: at('home-moon', 'A paper moon', 'home'), what: 'video' },
    { who: at('home-label', 'Shadow puppets', 'home'), what: 'link' },
    { who: at('home-star-phone', '', 'home'), what: 'decoration' },
    { who: at('about-words', 'Words about the artist', 'attic'), what: 'board' },
    { who: { project: "Night's Garden" }, what: 'video' },
    { who: { project: 'Paper Boats' }, what: 'category' },
  ])
})

test('with nothing live, everything is new', () => {
  const { boards, projects } = changes(() => {}, null)
  expect(boards.map((b) => [b.board, b.added])).toEqual([['home', 5], ['puppets', 4], ['about', 2]])
  expect(projects.map((p) => p.what)).toEqual([['new'], ['new'], ['new']])
})
