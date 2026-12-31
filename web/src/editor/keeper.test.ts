import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { draft as rows } from '../../test-site/draft.ts'
import type { EditorData } from '../server/editor-data.ts'
import type { Removal } from '../server/removal.ts'
import { applyEdits } from './apply-edits.ts'
import type { Edits } from './edits.ts'
import { keepDraft, type Server } from './keeper.ts'
import { rowsOf } from './rows.ts'
import type { Draft } from './what-changed.ts'

// The keeper against a server that holds a Draft of its own, answers when told
// to, and can be made to fail.

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const start: Draft = { shape: 1, ...rows }
const move = (id: string, x: number): Edits => ({ change: { placement: [{ piece_id: id, arrangement: 'desktop', x }] } })
const xOf = (draft: Draft, id: string) => draft.placement.find((p) => p.piece_id === id && p.arrangement === 'desktop')?.x
const has = (draft: Draft, id: string) => draft.piece.some((p) => p.id === id)

function setUp() {
  /** Of each removal, the Draft before it, and what Recently removed lists. */
  const stored = { draft: start, version: 5, removed: new Map<string, { before: Draft; listed: Removal }>() }
  const saves: Edits[] = []
  /** Set to make the next call go wrong. `lost` does the work, but the answer never arrives. */
  let next: { error?: string; lost?: boolean; refused?: string; nonsense?: boolean } = {}
  /** While set, answers wait for it. */
  let hold: Promise<void> | undefined

  async function call<T>(work: () => T): Promise<T | { refused: string }> {
    const { error, lost, refused, nonsense } = next
    next = {}
    await hold
    if (error) throw new Error(error)
    if (refused) return { refused }
    if (nonsense) return undefined as T
    const answer = work()
    if (lost) throw new Error('Failed to fetch')
    return answer
  }
  const change = (draft: Draft) => {
    stored.draft = draft
    stored.version++
    return stored.version
  }
  /** As the site answers: only the files that something uses. */
  const data = () => {
    const { draft } = stored
    const used = new Set([
      ...draft.piece.flatMap((p) => [p.media_id, p.pin_media_id]), ...draft.placement.map((p) => p.media_id),
      ...draft.project.flatMap((p) => [p.title_media_id, p.description_media_id]), ...draft.gallery_entry.map((e) => e.media_id),
    ])
    const removed = [...stored.removed.values()].map(({ listed }) => listed).reverse()
    return { version: stored.version, draft: { ...draft, media: draft.media.filter(({ id }) => used.has(id)) }, removed } as EditorData
  }
  const server: Server = {
    save: (edits) => call(() => {
      saves.push(edits)
      const there = new Set(stored.draft.piece.map((p) => p.id))
      const gone = (edits.change?.placement ?? []).map((p) => p.piece_id).filter((id) => !there.has(id))
      return { version: change(applyEdits(stored.draft, edits)), gone }
    }),
    remove: ({ kind, id, removal }) => call(() => {
      const { draft } = stored
      if (!draft[kind].some((row) => row.id === id)) return { refused: 'That is not in the Draft any more.' }
      stored.removed.set(removal, { before: draft, listed: { id: removal, kind, off_site_at: null, rows: rowsOf(draft, kind, id) } })
      const goes = (p: Draft['piece'][number]) => p.id === id || p.link_project_id === id
      const pieces = new Set(draft.piece.filter(goes).map((p) => p.id))
      return { removal, version: change({
        ...draft,
        project: draft.project.filter((p) => p.id !== id),
        gallery_entry: draft.gallery_entry.filter((e) => e.id !== id && e.project_id !== id),
        forward: draft.forward.filter((f) => f.project_id !== id),
        piece: draft.piece.filter((p) => !goes(p)),
        placement: draft.placement.filter((p) => !pieces.has(p.piece_id)),
      }) }
    }),
    make: ({ id, category, name }) => call(() => {
      const slug = 'given-by-the-server'
      const project = { id, category, slug, name, title_media_id: null, description_media_id: null, description_text: '' }
      const known = stored.draft.project.some((p) => p.id === id)
      return { slug, version: change(known ? stored.draft : { ...stored.draft, project: [...stored.draft.project, project] }) }
    }),
    move: ({ id, category }) => call(() => {
      const now = stored.draft.project.find((p) => p.id === id)
      if (!now) return { refused: 'That Project has been removed.' }
      const slug = category === 'puppets' ? now.slug.replace(/-2$/, '') : `${now.slug}-2`
      return { slug, version: change({ ...stored.draft, project: stored.draft.project.map((p) => (p === now ? { ...p, category, slug } : p)) }) }
    }),
    restore: (removal) => call(() => {
      const its = stored.removed.get(removal)
      if (!its) return { refused: 'That is no longer in Recently removed.' }
      stored.removed.delete(removal)
      return { version: change(its.before) }
    }),
    load: vi.fn(async () => {
      const answer = await call(data)
      if ('refused' in answer) throw new Error(answer.refused)
      return answer
    }),
  }
  const keeper = keepDraft(data(), server)
  const now = () => keeper.getSnapshot()
  /** Lets everything that can happen without waiting happen. */
  const settle = () => vi.advanceTimersByTimeAsync(0)
  return {
    keeper, now, settle, stored, saves, server,
    draft: () => now().data.draft,
    fail: (how: typeof next) => (next = how),
    pause: () => {
      let go = () => {}
      hold = new Promise((resolve) => (go = resolve))
      return () => { hold = undefined; go() }
    },
    /** What someone else does to the Draft meanwhile. */
    elsewhere: (edits: Edits) => change(applyEdits(stored.draft, edits)),
  }
}

test('a change shows at once, and is saved', async () => {
  const { keeper, now, draft, settle, stored } = setUp()
  expect(now().saving).toBe('saved')
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 10))
  expect(xOf(draft(), 'home-moth')).toBe(10)
  expect(now().saving).toBe('saving')
  await settle()
  expect(xOf(stored.draft, 'home-moth')).toBe(10)
  expect(now()).toMatchObject({ saving: 'saved', data: { version: 6 } })
})

test('saves go one at a time, and what changes meanwhile goes as one', async () => {
  const { keeper, settle, pause, saves, stored, draft } = setUp()
  const go = pause()
  for (const x of [10, 20, 30]) keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', x))
  keeper.change('move', { kind: 'piece', id: 'home-moon' }, move('home-moon', 40))
  go()
  await settle()
  expect(saves).toHaveLength(2)
  expect(saves[0]).toEqual(move('home-moth', 10))
  expect(xOf(stored.draft, 'home-moth')).toBe(30)
  expect(stored.draft).toEqual(draft())
})

test('undo and redo go through every step, and are saved too', async () => {
  const { keeper, now, draft, settle, stored } = setUp()
  expect(now()).toMatchObject({ undo: null, redo: null })
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 10))
  keeper.change('describe', { kind: 'piece', id: 'home-moon' }, { change: { piece: [{ id: 'home-moon', alt: 'The moon' }] } })
  expect(now()).toMatchObject({ undo: 'describe', redo: null })

  expect(keeper.undo()).toEqual({ kind: 'piece', id: 'home-moon' })
  expect(now()).toMatchObject({ undo: 'move', redo: 'describe' })
  expect(keeper.undo()).toEqual({ kind: 'piece', id: 'home-moth' })
  expect(draft()).toEqual(start)
  expect(keeper.undo()).toBeUndefined()
  await settle()
  expect(stored.draft).toEqual(start)

  keeper.redo()
  expect(xOf(draft(), 'home-moth')).toBe(10)
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 11))
  expect(now().redo).toBeNull()
  await settle()
  expect(stored.draft).toEqual(draft())
})

test('a change that changes nothing is no step, and is not sent', async () => {
  const { keeper, now, settle, saves } = setUp()
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 420))
  await settle()
  expect([now().undo, saves]).toEqual([null, []])
})

test('quick nudges of one piece are one step, until there is a pause', async () => {
  const { keeper, now, draft } = setUp()
  for (const x of [421, 422, 423]) keeper.change('nudge', { kind: 'piece', id: 'home-moth' }, move('home-moth', x), { join: true })
  await vi.advanceTimersByTimeAsync(1500)
  keeper.change('nudge', { kind: 'piece', id: 'home-moth' }, move('home-moth', 424), { join: true })
  keeper.undo()
  expect(xOf(draft(), 'home-moth')).toBe(423)
  keeper.undo()
  expect(xOf(draft(), 'home-moth')).toBe(420)
  expect(now().undo).toBeNull()
  keeper.redo()
  expect(xOf(draft(), 'home-moth')).toBe(423)
})

test('a removed piece comes back by undo, in the Draft as on the page', async () => {
  const { keeper, now, draft, settle, stored } = setUp()
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 10))
  keeper.remove('piece', 'home-moth')
  expect(has(draft(), 'home-moth')).toBe(false)
  expect(draft().placement.some((p) => p.piece_id === 'home-moth')).toBe(false)
  await settle()
  expect(has(stored.draft, 'home-moth')).toBe(false)

  expect(now().undo).toBe('remove')
  keeper.undo()
  expect(xOf(draft(), 'home-moth')).toBe(10)
  await settle()
  expect(xOf(stored.draft, 'home-moth')).toBe(10)
  keeper.redo()
  keeper.undo()
  await settle()
  expect(now().saving).toBe('saved')
  expect(has(stored.draft, 'home-moth')).toBe(true)
})

test('a removed piece comes back with its picture, though the Draft was read without it meanwhile', async () => {
  const { keeper, draft, settle } = setUp()
  const files = () => draft().media.map(({ id }) => id)
  // Nothing else uses its picture, or that would stay in the list.
  const { id, media_id: its } = draft().piece.find((p) => p.id === 'home-moon')!
  keeper.remove('piece', id)
  void keeper.reread()
  await settle()
  expect(files()).not.toContain(its)
  keeper.undo()
  expect(files()).toContain(its)
  await settle()
  expect(files()).toContain(its)
})

test('an added piece shows at once with its picture, and undo and redo take it off and put it back', async () => {
  const { keeper, now, draft, settle, stored } = setUp()
  const file = { id: 'boat', file: 'boat-1.png', kind: 'image' as const, width: 300, height: 200 }
  const spot = { x: 100, y: 200, width: 150, rotation: 0, stack: 99, waiting: 0 as const, media_id: null }
  keeper.add('piece', {
    media: [file],
    piece: [{
      id: 'new', board: 'home', kind: 'plain', media_id: 'boat', alt: '', link_project_id: null, link_board: null, link_url: null,
      pin_media_id: null, pin_x: null, pin_y: null, pin_width: null, pin_rotation: null,
    }],
    placement: [
      { piece_id: 'new', arrangement: 'desktop', ...spot },
      { piece_id: 'new', arrangement: 'phone', ...spot, waiting: 1 },
    ],
  })
  const shown = () => ({ piece: has(draft(), 'new'), file: draft().media.some(({ id }) => id === 'boat'), saved: has(stored.draft, 'new') })

  expect(shown()).toEqual({ piece: true, file: true, saved: false })
  expect(now().undo).toBe('add')
  await settle()
  expect(shown()).toEqual({ piece: true, file: true, saved: true })

  expect(keeper.undo()).toEqual({ kind: 'piece', id: 'new' })
  await settle()
  expect(shown()).toMatchObject({ piece: false, saved: false })
  expect(now().redo).toBe('add')

  keeper.redo()
  await settle()
  expect(shown()).toEqual({ piece: true, file: true, saved: true })
  expect(draft().placement.filter((p) => p.piece_id === 'new')).toHaveLength(2)

  // Taken off a second time, by the same step.
  keeper.undo()
  await settle()
  expect(shown()).toMatchObject({ piece: false, saved: false })
  expect(now()).toMatchObject({ saving: 'saved', trouble: null })
})

const boat = { id: 'boat', file: 'boat-1.png', kind: 'image' as const, width: 300, height: 200 }
const project = (draft: Draft, id: string) => draft.project.find((p) => p.id === id)
const files = (draft: Draft) => draft.media.map(({ id }) => id)

test('what is removed is listed at once, with all it took, until it is back', async () => {
  const { keeper, now, settle } = setUp()
  const listed = () => now().data.removed.map(({ kind, off_site_at, rows }) => ({ kind, off_site_at, pieces: rows.piece?.map((p) => p.id) }))
  const both = [
    { kind: 'project', off_site_at: null, pieces: ['puppets-boats'] },
    { kind: 'piece', off_site_at: null, pieces: ['home-moon'] },
  ]
  keeper.remove('piece', 'home-moon')
  keeper.remove('project', 'p-boats')
  expect(listed()).toEqual(both)
  await settle()
  void keeper.reread()
  await settle()
  expect(listed()).toEqual(both)
  keeper.undo()
  expect(listed()).toEqual(both.slice(1))
  await settle()
  expect(listed()).toEqual(both.slice(1))
})

test('what was removed long ago can be put back, as one step of undo', async () => {
  const { keeper, now, draft, settle, stored } = setUp()
  const where = () => [has(draft(), 'home-moon'), has(stored.draft, 'home-moon'), now().data.removed.length]
  keeper.remove('piece', 'home-moon')
  const read = keeper.reread({ forget: true })
  await settle()
  await read
  expect([...where(), now().undo]).toEqual([false, false, 1, null])

  keeper.putBack(now().data.removed[0]!)
  expect(where()).toEqual([true, false, 0])
  expect(files(draft())).toContain('moon')
  await settle()
  expect([...where(), now().undo]).toEqual([true, true, 0, 'put back'])

  expect(keeper.undo()).toEqual({ kind: 'piece', id: 'home-moon' })
  await settle()
  expect(where()).toEqual([false, false, 1])
  keeper.redo()
  await settle()
  expect(where()).toEqual([true, true, 0])
})

test('a removal that was put back can still be undone after the putting back is', async () => {
  const { keeper, now, settle, stored } = setUp()
  keeper.remove('piece', 'home-moon')
  keeper.putBack(now().data.removed[0]!)
  keeper.undo()
  keeper.undo()
  await settle()
  expect(has(stored.draft, 'home-moon')).toBe(true)
  expect(now()).toMatchObject({ saving: 'saved', trouble: null, undo: null })
})

test('something added to a Gallery is one step, and comes and goes with its picture', async () => {
  const { keeper, draft, settle, stored } = setUp()
  const inIt = (where: Draft) => where.gallery_entry.filter((e) => e.project_id === 'p-boats').map((e) => e.id)
  keeper.add('gallery_entry', { media: [boat], gallery_entry: [{ id: 'g-new', project_id: 'p-boats', media_id: 'boat', alt: '', position: 2 }] })
  expect([inIt(draft()), files(draft()).includes('boat')]).toEqual([['g-boats-1', 'g-new'], true])
  await settle()
  expect(inIt(stored.draft)).toEqual(['g-boats-1', 'g-new'])
  expect(keeper.undo()).toEqual({ kind: 'gallery_entry', id: 'g-new' })
  await settle()
  expect([inIt(draft()), inIt(stored.draft)]).toEqual([['g-boats-1'], ['g-boats-1']])
  keeper.redo()
  await settle()
  expect([inIt(draft()), inIt(stored.draft)]).toEqual([['g-boats-1', 'g-new'], ['g-boats-1', 'g-new']])
})

test('a new Project shows at once, takes changes before its answer, and gets its address from the server', async () => {
  const { keeper, draft, settle, stored, pause, now } = setUp()
  const go = pause()
  keeper.add('project', { project: [{
    id: 'p-new', category: 'puppets', slug: 'tin-birds', name: 'Tin Birds', title_media_id: null, description_media_id: null, description_text: '',
  }] })
  keeper.change('type the Description', { kind: 'project', id: 'p-new' }, { change: { project: [{ id: 'p-new', description_text: 'Birds' }] } })
  expect(project(draft(), 'p-new')).toMatchObject({ name: 'Tin Birds', description_text: 'Birds' })
  go()
  await settle()
  expect(project(draft(), 'p-new')).toMatchObject({ slug: 'given-by-the-server', description_text: 'Birds' })
  expect(stored.draft).toEqual(draft())
  keeper.undo()
  expect(keeper.undo()).toEqual({ kind: 'project', id: 'p-new' })
  await settle()
  expect([project(draft(), 'p-new'), project(stored.draft, 'p-new')]).toEqual([undefined, undefined])
  expect(now()).toMatchObject({ saving: 'saved', trouble: null })
})

test('a removed Project takes its Gallery and what opens it, and undo brings all of it back', async () => {
  const { keeper, draft, settle, stored } = setUp()
  const left = () => ({
    project: !!project(draft(), 'p-moth'),
    gallery: draft().gallery_entry.filter((e) => e.project_id === 'p-moth').length,
    opens: draft().piece.filter((p) => p.link_project_id === 'p-moth').map((p) => p.id),
    places: draft().placement.filter((p) => ['home-moth', 'puppets-moth', 'puppets-label'].includes(p.piece_id)).length,
  })
  keeper.remove('project', 'p-moth')
  expect(left()).toEqual({ project: false, gallery: 0, opens: [], places: 0 })
  void keeper.reread()
  await settle()
  expect(files(draft())).not.toContain('moth-film')
  keeper.undo()
  expect(left()).toEqual({ project: true, gallery: 2, opens: ['home-moth', 'puppets-moth', 'puppets-label'], places: 6 })
  expect(files(draft())).toContain('moth-film')
  await settle()
  expect(stored.draft).toEqual(start)
})

test('a Project moves to another Category and back, with the addresses the server gives', async () => {
  const { keeper, draft, settle, stored } = setUp()
  const where = () => [draft(), stored.draft].map((d) => `${project(d, 'p-boats')!.category}/${project(d, 'p-boats')!.slug}`)
  keeper.move('p-boats', 'music')
  expect(where()[0]).toBe('music/paper-boats')
  await settle()
  expect(where()).toEqual(['music/paper-boats-2', 'music/paper-boats-2'])
  expect(keeper.undo()).toEqual({ kind: 'project', id: 'p-boats' })
  await settle()
  expect(where()).toEqual(['puppets/paper-boats', 'puppets/paper-boats'])
  keeper.move('p-boats', 'puppets')
  expect(keeper.getSnapshot().redo).toBe('move to another Board')
})

test('a swapped title comes with its picture, and undo brings the old one back, though the Draft was read meanwhile', async () => {
  const { keeper, draft, settle, stored } = setUp()
  // As its upload left it.
  stored.draft = { ...stored.draft, media: [...stored.draft.media, boat] }
  const swap = { change: { project: [{ id: 'p-boats', title_media_id: 'boat' }] } }
  keeper.change('swap the title', { kind: 'project', id: 'p-boats' }, swap, { files: [boat] })
  expect(files(draft())).toContain('boat')
  void keeper.reread()
  await settle()
  // Nothing else uses the old one.
  expect([files(draft()).includes('boat'), files(draft()).includes('label-boats')]).toEqual([true, false])
  keeper.undo()
  expect(project(draft(), 'p-boats')!.title_media_id).toBe('label-boats')
  expect(files(draft())).toContain('label-boats')
  await settle()
  void keeper.reread()
  await settle()
  keeper.redo()
  expect(files(draft())).toContain('boat')
})

test.each(['make', 'move'])('a %s whose answer got lost is not done twice, nor called a problem', async (what) => {
  const { keeper, now, draft, fail, stored } = setUp()
  fail({ lost: true })
  if (what === 'move') keeper.move('p-boats', 'music')
  else keeper.add('project', { project: [{ ...project(start, 'p-harbor')!, id: 'p-new', name: 'Tin Birds', slug: 'tin-birds' }] })
  await vi.advanceTimersByTimeAsync(3000)
  expect(now()).toMatchObject({ saving: 'saved', trouble: null })
  expect(stored.draft).toEqual(draft())
})

test('moving what someone else removed is told, and the Project goes', async () => {
  const { keeper, now, draft, settle, stored } = setUp()
  stored.draft = { ...start, project: start.project.filter((p) => p.id !== 'p-harbor') }
  keeper.move('p-harbor', 'music')
  await settle()
  expect(now()).toMatchObject({ saving: 'saved', trouble: 'That Project has been removed.' })
  expect(project(draft(), 'p-harbor')).toBeUndefined()
})

test('a save that fails says so and is tried again, with nothing lost', async () => {
  const { keeper, now, draft, settle, fail, stored } = setUp()
  fail({ error: 'Failed to fetch' })
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 10))
  await settle()
  expect(now()).toMatchObject({ saving: 'failing', tries: 1 })
  keeper.change('move', { kind: 'piece', id: 'home-moon' }, move('home-moon', 20))
  expect(xOf(draft(), 'home-moon')).toBe(20)
  await vi.advanceTimersByTimeAsync(3000)
  expect(now()).toMatchObject({ saving: 'saved', tries: 0 })
  expect(stored.draft).toEqual(draft())
})

test('an answer that makes no sense, as from a page to sign in on, counts as none', async () => {
  const { keeper, now, settle, fail, stored } = setUp()
  fail({ nonsense: true })
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 10))
  await settle()
  expect(now()).toMatchObject({ saving: 'failing', tries: 1 })
  await vi.advanceTimersByTimeAsync(3000)
  expect(now().saving).toBe('saved')
  expect(xOf(stored.draft, 'home-moth')).toBe(10)
})

test('back online, it does not wait for the next try', async () => {
  const { keeper, now, settle, fail } = setUp()
  fail({ error: 'Failed to fetch' })
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 10))
  await settle()
  keeper.tryNow()
  await settle()
  expect(now().saving).toBe('saved')
})

test.each(['save', 'remove', 'restore'])('a %s whose answer got lost is not done twice, nor called a problem', async (what) => {
  const { keeper, now, draft, settle, fail, stored } = setUp()
  if (what === 'restore') {
    keeper.remove('piece', 'home-moth')
    await settle()
  }
  fail({ lost: true })
  if (what === 'save') keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 10))
  else if (what === 'remove') keeper.remove('piece', 'home-moth')
  else keeper.undo()
  await vi.advanceTimersByTimeAsync(3000)
  expect(now()).toMatchObject({ saving: 'saved', trouble: null })
  expect(stored.draft).toEqual(draft())
  expect(has(draft(), 'home-moth')).toBe(what !== 'remove')
})

test('what someone else changed arrives with the next save, and hers stays on top', async () => {
  const { keeper, now, draft, settle, elsewhere, server } = setUp()
  elsewhere(move('home-moon', 77))
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 10))
  await settle()
  expect(server.load).toHaveBeenCalledTimes(1)
  expect([xOf(draft(), 'home-moon'), xOf(draft(), 'home-moth')]).toEqual([77, 10])
  expect(now()).toMatchObject({ saving: 'saved', data: { version: 7 } })
})

test('a change to what someone else removed goes, and the piece with it', async () => {
  const { keeper, now, draft, settle, stored } = setUp()
  stored.draft = { ...start, piece: start.piece.filter((p) => p.id !== 'home-moth'), placement: start.placement.filter((p) => p.piece_id !== 'home-moth') }
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 10))
  await settle()
  expect(has(draft(), 'home-moth')).toBe(false)
  expect(now().saving).toBe('saved')
})

test('a refusal is told, and the page goes back to what is in the Draft', async () => {
  const { keeper, now, draft, settle, fail } = setUp()
  fail({ refused: 'A video can only go in a Gallery.' })
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 10))
  await settle()
  expect(now()).toMatchObject({ saving: 'saved', trouble: 'A video can only go in a Gallery.' })
  expect(xOf(draft(), 'home-moth')).toBe(420)
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 11))
  expect(now().trouble).toBeNull()
})

test('reading the Draft again waits for what is on its way', async () => {
  const { keeper, draft, settle, elsewhere } = setUp()
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 10))
  elsewhere(move('home-moon', 77))
  const read = keeper.reread()
  await settle()
  await read
  expect([xOf(draft(), 'home-moon'), xOf(draft(), 'home-moth')]).toEqual([77, 10])
})

test('after a discard there is nothing to undo', async () => {
  const { keeper, now, settle } = setUp()
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 10))
  const read = keeper.reread({ forget: true })
  await settle()
  await read
  expect(now()).toMatchObject({ undo: null, redo: null })
})

test('the page hears of every change, and nothing changes in between', () => {
  const { keeper, now } = setUp()
  const heard = vi.fn()
  const stop = keeper.subscribe(heard)
  expect(now()).toBe(now())
  keeper.change('move', { kind: 'piece', id: 'home-moth' }, move('home-moth', 10))
  expect(heard).toHaveBeenCalled()
  stop()
  heard.mockClear()
  keeper.undo()
  expect(heard).not.toHaveBeenCalled()
})

test('with everything saved, not reaching the server is no save that fails', async () => {
  const { keeper, now, settle, fail } = setUp()
  fail({ error: 'Failed to fetch' })
  const read = keeper.reread()
  await settle()
  expect(now()).toMatchObject({ saving: 'saved', tries: 1 })
  await vi.advanceTimersByTimeAsync(3000)
  await read
  expect(now()).toMatchObject({ saving: 'saved', tries: 0 })
})
