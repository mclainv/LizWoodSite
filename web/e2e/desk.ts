// What the tests of the Editor's desk share. The page is the real one, but its
// server is played here, so that each test has a Draft of its own.
import type { Page } from '@playwright/test'
import { COPY_SHAPE, type PublishedCopy } from '../src/content/published-copy.ts'
import type { EditorData } from '../src/server/editor-data.ts'
import { draft as rows } from '../test-site/draft.ts'

const star = rows.media.find(({ id }) => id === 'star')!
const pin = rows.media.find(({ id }) => id === 'pink-pin')!

const data: EditorData = {
  email: 'liz@example.com',
  version: 1,
  draft: { shape: COPY_SHAPE, ...rows },
  live: null,
  progress: { number: 1, state: 'live', onItsWay: false, live: 1 } as EditorData['progress'],
  removed: [],
  ready: [{ ...pin, ready: 'pin' }, { ...star, id: 'star-pin', ready: 'pin' }, { ...star, ready: 'star' }],
  canBuild: false,
}

/** Opens the Editor. Answers with a server that can be made to fail, and that counts what it was sent. */
export async function openDesk(page: Page, path = '/edit', { live = false } = {}) {
  const site = { shape: COPY_SHAPE, ...rows, project: rows.project.filter((project) => project.title_media_id) } as PublishedCopy
  const answer = { ...data, live: live ? { number: 1, site } : null }
  const server = { fails: false, saves: 0, uploads: [] as URL[] }
  let version = data.version
  await page.route('**/_serverFn/**', async (route) => {
    if (server.fails) return route.abort()
    // As TanStack Start marks a server function's own Response.
    const headers = { 'x-tss-raw': 'true' }
    if (route.request().method() === 'GET') return route.fulfill({ json: { ...answer, version }, headers })
    server.saves++
    version++
    return route.fulfill({ json: { result: { version, gone: [] } } })
  })
  // Whatever is sent, the paper moon is what arrives, or the film of the moths.
  await page.route('**/edit/files/**', async (route) => {
    if (server.fails) return route.abort()
    const url = new URL(route.request().url())
    server.uploads.push(url)
    const [, id, step] = /files\/([^/]+)(?:\/(.+))?$/.exec(url.pathname)!
    if (step === 'done') return route.fulfill({ json: { file: { id, file: 'puppets/moth-parade.mp4', kind: 'video', width: 64, height: 36 } } })
    if (step) return route.fulfill({ json: { etag: `part ${step}` } })
    if (route.request().headers()['content-type'] === 'video/mp4') return route.fulfill({ json: { upload: 'an-upload' } })
    const size = { width: Number(url.searchParams.get('width')), height: Number(url.searchParams.get('height')) }
    return route.fulfill({ json: { file: { id, file: 'home/cut-out-moon.png', kind: 'image', ...size } } })
  })
  await page.goto(path)
  // The page that says Loading… has no bar yet.
  await page.getByLabel('Saving').waitFor()
  await page.locator('[data-board], main h1').first().waitFor()
  // Until a picture is there, all of it counts as solid.
  await page.waitForFunction(() => [...document.images].every((image) => image.complete || image.loading === 'lazy'))
  return server
}

export type View = 'desktop' | 'phone'
export const stage = (page: Page, view: View) => page.locator(`[data-stage="${view}"]`)

/** Where a piece lies in one Arrangement, in Board units, as the page draws it. */
export const spot = (page: Page, view: View, id: string) =>
  stage(page, view)
    .locator(`[data-piece="${id}"]`)
    .evaluate(({ style }) => {
      const number = (name: string) => Number.parseFloat(style.getPropertyValue(name))
      return { x: number('--dx'), y: number('--dy'), width: number('--dw'), turn: number('--dr'), stack: number('--dz') }
    })

/** Where a point of the Board is on the screen, and how many px a Board unit is. */
export async function at(page: Page, view: View, x: number, y: number) {
  const box = (await stage(page, view).locator('[data-board]').boundingBox())!
  const unit = box.width / (view === 'desktop' ? 1500 : 390)
  return { x: box.x + x * unit, y: box.y + y * unit, unit }
}

export async function click(page: Page, view: View, x: number, y: number) {
  const point = await at(page, view, x, y)
  await page.mouse.click(point.x, point.y)
}

/** Drags with the mouse, by screen px. */
export async function drag(page: Page, from: { x: number; y: number }, by: { x: number; y: number }, drop = true) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + by.x / 2, from.y + by.y / 2)
  await page.mouse.move(from.x + by.x, from.y + by.y)
  if (drop) await page.mouse.up()
}

/** The middle of a handle of the picked piece. */
export async function handle(page: Page, name: string) {
  const box = (await page.locator(`[data-handle="${name}"]`).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
