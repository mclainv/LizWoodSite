import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { loadTestSite, migrate, rows, run } from '../../test-site/database.ts'
import { fixedPages } from '../../test-site/fixed-pages.ts'
import { buildFailed, buildHook, liveNumber, progressOf, publish, tryAgain } from './publish.ts'

beforeAll(migrate)
beforeEach(loadTestSite)
afterEach(() => void vi.restoreAllMocks())

const TEN = new Date('2026-12-28T10:00:00Z')
const after = (minutes: number, seconds = 0) => new Date(TEN.getTime() + (minutes * 60 + seconds) * 1000)

const taken = () => vi.fn(() => Promise.resolve(true))
const refused = () => vi.fn(() => Promise.resolve(false))
const by = 'liz@example.com'
const send = (askForBuild: (() => Promise<boolean>) | undefined, version = 0) =>
  publish(run, { by, version, categories: fixedPages.categories, askForBuild, now: TEN })
const copies = async () => (await rows('SELECT count(*) AS n FROM published'))[0]?.n

test('publishing saves a copy and asks for a build', async () => {
  const askForBuild = taken()
  expect(await send(askForBuild)).toEqual({ number: 1, build: 'started' })
  expect(askForBuild).toHaveBeenCalledTimes(1)
  expect(await progressOf(run, null, after(1))).toEqual({ state: 'publishing', number: 1, live: null, onItsWay: true })
})

test('with no deploy hook the copy is saved and waits for a build', async () => {
  expect(await send(undefined)).toEqual({ number: 1, build: 'no-hook' })
  expect(await progressOf(run, null, after(60))).toEqual({ state: 'waiting', number: 1, live: null, onItsWay: false })
})

test('a hook that does not answer leaves the copy saved, and marked failed', async () => {
  expect(await send(refused())).toEqual({ number: 1, build: 'failed' })
  expect(await copies()).toBe(1)
  expect(await progressOf(run, null, TEN)).toMatchObject({ state: 'failed' })
})

test('the copy is live once the site shows its number', async () => {
  await send(taken())
  expect(await progressOf(run, 1, after(90))).toEqual({ state: 'live', number: 1, live: 1, onItsWay: false })
})

test('a build not heard from in 25 minutes has failed', async () => {
  await send(taken())
  expect(await progressOf(run, null, after(24, 59))).toMatchObject({ state: 'publishing' })
  expect(await progressOf(run, null, after(25))).toMatchObject({ state: 'failed' })
})

test('before the first copy there is nothing on its way', async () => {
  expect(await progressOf(run, null, TEN)).toEqual({ state: 'live', number: null, live: null, onItsWay: false })
})

test('a withdrawn copy does not count', async () => {
  await send(taken())
  await send(taken(), 1)
  await run([{ sql: `UPDATE published SET withdrawn_at = datetime('now') WHERE number = 2` }])
  expect(await progressOf(run, 1, TEN)).toEqual({ state: 'live', number: 1, live: 1, onItsWay: false })
})

test('publishing something other than what was shown is refused, and no build is asked for', async () => {
  const askForBuild = taken()
  expect(await send(askForBuild, 7)).toEqual({ refused: expect.stringContaining('has just changed') as string })
  expect(askForBuild).not.toHaveBeenCalled()
  expect(await copies()).toBe(0)
})

test('two people pressing Publish at once make one copy and one build', async () => {
  const askForBuild = taken()
  const both = await Promise.all([send(askForBuild), send(askForBuild)])
  expect(both.filter((one) => 'refused' in one)).toHaveLength(1)
  expect(askForBuild).toHaveBeenCalledTimes(1)
  expect(await copies()).toBe(1)
})

const again = (askForBuild: (() => Promise<boolean>) | undefined, now = after(30), live: number | null = null) =>
  tryAgain(run, { askForBuild, live, now })

test('trying again asks for the build without making a new copy', async () => {
  await send(refused())
  const askForBuild = taken()
  expect(await again(askForBuild, after(1))).toEqual({ build: 'started' })
  expect(askForBuild).toHaveBeenCalledTimes(1)
  expect(await copies()).toBe(1)
  expect(await progressOf(run, null, after(2))).toMatchObject({ state: 'publishing', number: 1 })
})

test.each([
  ['that timed out', taken(), 30],
  ['that waited with no hook', undefined, 1],
])('a copy %s can be tried again', async (_, first, minutes) => {
  await send(first)
  expect(await again(taken(), after(minutes))).toEqual({ build: 'started' })
})

test('nothing is asked for while a build is on its way, or once it is live', async () => {
  await send(taken())
  const askForBuild = taken()
  expect(await again(askForBuild, after(1))).toEqual({ build: 'not-needed' })
  expect(await again(askForBuild, after(30), 1)).toEqual({ build: 'not-needed' })
  expect(askForBuild).not.toHaveBeenCalled()
})

test('two people trying again at once ask once', async () => {
  await send(refused())
  const askForBuild = taken()
  await Promise.all([again(askForBuild), again(askForBuild)])
  expect(askForBuild).toHaveBeenCalledTimes(1)
})

test('trying again with no hook says so, and one that fails again stays failed', async () => {
  await send(refused())
  expect(await again(undefined)).toEqual({ build: 'no-hook' })
  expect(await again(refused())).toEqual({ build: 'failed' })
  expect(await progressOf(run, null, after(31))).toMatchObject({ state: 'failed' })
})

test('a failed build is worth telling about once, and only when a copy was waiting', async () => {
  expect(await buildFailed(run, 0, TEN)).toBe(false) // nothing published
  await send(taken())
  expect(await buildFailed(run, 1, after(2))).toBe(false) // already live: some other build failed
  expect(await buildFailed(run, 0, after(2))).toBe(true)
  expect(await buildFailed(run, 0, after(3))).toBe(false)
  expect(await progressOf(run, 0, after(3))).toMatchObject({ state: 'failed' })
})

test('the deploy hook is sent a POST, and only a good answer counts', async () => {
  const sent = vi.spyOn(globalThis, 'fetch')
  const askForBuild = buildHook('https://hooks.example/deploy')!
  sent.mockResolvedValueOnce(new Response('ok'))
  expect(await askForBuild()).toBe(true)
  expect(sent).toHaveBeenLastCalledWith('https://hooks.example/deploy', expect.objectContaining({ method: 'POST' }))
  sent.mockResolvedValueOnce(new Response('no', { status: 500 }))
  expect(await askForBuild()).toBe(false)
  sent.mockRejectedValueOnce(new Error('unreachable'))
  expect(await askForBuild()).toBe(false)
  expect(buildHook(undefined)).toBeUndefined()
  expect(buildHook('')).toBeUndefined()
})

test('what is live is what the deployment says it was built from', async () => {
  const assets = (response: Response) => ({ fetch: () => Promise.resolve(response) }) as unknown as Fetcher
  expect(await liveNumber(assets(Response.json({ number: 12 })))).toBe(12)
  expect(await liveNumber(assets(new Response('Not found', { status: 404 })))).toBeNull()
})
