import { expect, test, type Page } from '@playwright/test'
import { rowsOf, without } from '../src/editor/rows.ts'
import { publishable, type Draft } from '../src/editor/what-changed.ts'
import { click, openDesk } from './desk.ts'

// Publishing, discarding and Recently removed, wherever that leads. The server
// is played by e2e/desk.ts; e2e/editor.spec.ts does it all with the real one.

const isSmall = (page: Page) => page.viewportSize()!.width < 700
const bar = (page: Page, name = 'Publish') => page.getByRole('button', { name, exact: true })
const sheet = (page: Page) => page.getByRole('dialog')
const title = (page: Page) => sheet(page).getByRole('heading', { level: 2 })
const lines = (page: Page) => sheet(page).getByRole('link')
const picked = (page: Page) => page.locator('[data-picked]')
const saved = (page: Page) => expect(page.getByLabel('Saving')).toHaveText(/^Saved/)

/** The moths of the Home Board moved, since what visitors see. */
const moved = { live: true, change: (draft: Draft) => void (draft.placement.find(({ piece_id }) => piece_id === 'home-moth')!.x += 10) }
const going = { number: 2, state: 'publishing', onItsWay: true, live: 1 } as const

test('with nothing changed there is nothing to publish, but what stays in the Draft is told', async ({ page }) => {
  await openDesk(page, '/edit', { live: true })
  await bar(page).click()
  await expect(title(page)).toHaveText('Nothing to publish')
  await expect(sheet(page).getByRole('button')).toHaveText([''])
  await expect(lines(page)).toHaveText([/^Glass HarborStill needs a title picture, /])
  await lines(page).click()
  await expect(page).toHaveURL(/project=p-harbor/)
  await expect(sheet(page)).toHaveCount(0)
})

test('what will go live is listed, and each line leads to its place', async ({ page }) => {
  await openDesk(page, '/edit', moved)
  await bar(page).click()
  await expect(title(page)).toHaveText('What will go live')
  await expect(lines(page)).toHaveText([
    'Home Board1 moved in the computer view',
    /^Glass Harbor/,
    'Not placed in the phone view of Shadow puppetsPaper boats. Until you move it, visitors see it where the site put it.',
  ])
  await page.keyboard.press('Escape')
  await expect(sheet(page)).toHaveCount(0)

  // Its view opens, if it was closed, and it is picked there.
  if (!isSmall(page)) await page.getByRole('button', { name: 'Phone', exact: true }).click()
  await bar(page).click()
  await lines(page).filter({ hasText: 'Not placed' }).click()
  await expect(page).toHaveURL(/board=puppets/)
  await expect(page.locator('[data-stage="phone"] [data-picked="puppets-boats"]')).toBeInViewport()
})

test('something without a description is led to on the same Board, with the box for it open', async ({ page }) => {
  await openDesk(page, '/edit', { live: true, change: (draft) => (draft.piece.find(({ id }) => id === 'home-moon')!.alt = '') })
  await bar(page).click()
  await lines(page).filter({ hasText: 'Picture on Home. Screen readers will skip it.' }).click()
  await expect(picked(page)).toHaveAttribute('data-picked', 'home-moon')
  await page.keyboard.type('A moon of paper')
  await expect(page.locator('textarea')).toHaveValue('A moon of paper')
})

test('a publish is followed from anywhere in the Editor until it is live', async ({ page }) => {
  const server = await openDesk(page, '/edit', moved)
  await bar(page).click()
  server.onPost = () => {
    server.data.progress = going
    return { number: 2, build: 'started' }
  }
  await sheet(page).getByRole('button', { name: 'Publish changes' }).click()
  await expect(title(page)).toHaveText('Going live')
  await expect(title(page)).toBeFocused()
  await expect(sheet(page).getByRole('button')).toHaveText([''])
  await page.keyboard.press('Escape')
  await expect(bar(page, 'Going live…')).toBeVisible()

  const site = publishable(server.data.draft)
  server.data = { ...server.data, live: { number: 2, site }, progress: { ...going, state: 'live', onItsWay: false, live: 2 } }
  await expect(bar(page)).toBeVisible({ timeout: 12_000 })
  await bar(page).click()
  await expect(title(page)).toHaveText('It’s live')
})

test('a publish that failed says so, and can be tried again', async ({ page }) => {
  const server = await openDesk(page, '/edit', { live: true })
  server.data.progress = { ...going, state: 'failed' }
  await bar(page).click()
  await expect(title(page)).toHaveText('It didn’t go live')
  // An earlier one may still arrive, so there is no going back yet.
  await expect(sheet(page).getByRole('button', { name: /Discard/ })).toHaveCount(0)

  server.data.progress = { ...going, state: 'failed', onItsWay: false }
  await page.keyboard.press('Escape')
  await bar(page, 'Didn’t go live').click()
  await expect(sheet(page).getByRole('button', { name: /Discard/ })).toBeVisible()
  server.onPost = () => {
    server.data.progress = { ...going, number: 3 }
    return { number: 3, build: 'started' }
  }
  await sheet(page).getByRole('button', { name: 'Try again' }).click()
  await expect(title(page)).toHaveText('Going live')
})

test('why it could not be published is said beside the button, which stays where it was', async ({ page }) => {
  const server = await openDesk(page, '/edit', moved)
  await bar(page).click()
  const send = sheet(page).getByRole('button', { name: 'Publish changes' })
  const before = await send.boundingBox()
  server.onPost = () => ({ refused: 'The Draft has just changed. Look through it again first.' })
  await send.click()
  await expect(sheet(page).getByRole('alert')).toHaveText('The Draft has just changed. Look through it again first.')
  server.fails = true
  await send.click()
  await expect(sheet(page).getByRole('alert')).toHaveText('No answer from the site. Try again in a moment.')
  expect(await send.boundingBox()).toEqual(before)
})

test('nothing is published or discarded until the last changes are saved, and the window says why', async ({ page }) => {
  const server = await openDesk(page, '/edit', moved)
  server.fails = true
  await (isSmall(page) ? click(page, 'phone', 250, 330) : click(page, 'desktop', 560, 470))
  await page.keyboard.press('ArrowRight')
  await expect(page.getByLabel('Saving')).not.toHaveText(/^Saved/)
  await page.keyboard.press('Escape')
  await bar(page).click()
  const why = sheet(page).getByText('Your last changes aren’t saved yet, and this has to wait for them.')
  await expect(why).toBeVisible()
  await expect(sheet(page).getByRole('button', { name: 'Publish changes' })).toBeDisabled()
  await sheet(page).getByRole('button', { name: 'Discard changes instead…' }).click()
  await expect(why).toBeVisible()
  await expect(sheet(page).getByRole('button', { name: 'Discard changes', exact: true })).toBeDisabled()
})

test('discarding says what will be lost, and can be left', async ({ page }) => {
  const server = await openDesk(page, '/edit', moved)
  await bar(page).click()
  await sheet(page).getByRole('button', { name: 'Discard changes instead…' }).click()
  await expect(title(page)).toHaveText('Discard changes?')
  await expect(title(page)).toBeFocused()
  await expect(lines(page)).toHaveText([/^Home Board1 moved/])
  await expect(sheet(page).getByText('Glass Harbor isn’t finished, so it stays in your Draft.')).toBeVisible()
  await sheet(page).getByRole('button', { name: 'Keep my changes' }).click()
  await expect(title(page)).toHaveText('What will go live')

  await sheet(page).getByRole('button', { name: 'Discard changes instead…' }).click()
  server.onPost = () => void (server.data.draft = server.data.live!.site)
  await sheet(page).getByRole('button', { name: 'Discard changes', exact: true }).click()
  await expect(title(page)).toHaveText('Nothing to publish')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
})

test('what is removed is listed with its picture, put back, and that undone', async ({ page }) => {
  const server = await openDesk(page, '/edit', { live: true })
  await (isSmall(page) ? click(page, 'phone', 250, 330) : click(page, 'desktop', 560, 470))
  server.onPost = () => {
    const { draft } = server.data
    const removed = [{ id: 'r', kind: 'piece' as const, off_site_at: null, rows: rowsOf(draft, 'piece', 'home-moon') }]
    server.data = { ...server.data, draft: without(draft, 'piece', 'home-moon'), removed }
  }
  await page.keyboard.press('Delete')
  await saved(page)
  server.onPost = undefined
  if (isSmall(page)) await page.getByRole('button', { name: 'Boards' }).first().click()
  await page.getByRole('link', { name: 'Recently removed' }).click()
  const moon = page.getByRole('main').getByRole('listitem')
  await expect(moon).toHaveText(/^A paper moonPicture on HomeStill on the live site until you publish/)
  await expect.poll(() => moon.locator('img').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)

  await moon.getByRole('button', { name: 'Put back A paper moon' }).click()
  await expect(page.getByText('Nothing here.')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page).toHaveURL(/board=home/)
  await expect(page.locator('[data-board]').first()).toBeVisible()
  await expect(page.locator('[data-piece="home-moon"]')).toHaveCount(0)
})
