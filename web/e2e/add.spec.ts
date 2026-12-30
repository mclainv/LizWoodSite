import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { openDesk, spot, stage } from './desk.ts'

// Adding to a Board. The server is played by e2e/desk.ts.

const moon = { name: 'Moon.png', mimeType: 'image/png', buffer: readFileSync('test-site/media/home/cut-out-moon.png') }
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Add to Home' })
const openSheet = (page: Page) => page.getByRole('button', { name: 'Add', exact: true }).click()
const choose = (page: Page, file: typeof moon) => sheet(page).getByLabel('Choose a picture').setInputFiles(file)
const picked = (page: Page) => page.locator('[data-picked]').getAttribute('data-picked')
const isSmall = (page: Page) => page.viewportSize()!.width < 700

test('a picture goes up with its size and where it shows, and is picked where it was put', async ({ page }) => {
  const server = await openDesk(page)
  await openSheet(page)
  await expect(sheet(page).getByLabel('Choose a picture')).toBeFocused()
  await choose(page, moon)
  await expect(sheet(page)).toHaveCount(0)
  const [url] = server.uploads
  expect(Object.fromEntries(url!.searchParams)).toMatchObject({ name: 'Moon.png', width: '64', height: '64' })

  const id = (await picked(page))!
  const view = isSmall(page) ? 'phone' : 'desktop'
  const { x, y, width } = await spot(page, view, id)
  expect(width).toBeGreaterThan(60)
  expect([x > 0, y > 0, x < (view === 'phone' ? 390 : 1500)]).toEqual([true, true, true])
  await expect(page.getByRole('toolbar').getByRole('button', { name: 'Pin' })).toBeVisible()
  await expect(page.getByLabel('Saving')).toHaveText(/^Saved/)
  expect(server.saves).toBe(1)

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(stage(page, view).locator(`[data-piece="${id}"]`)).toHaveCount(0)
})

test('it waits in the other view, and says so there', async ({ page }) => {
  test.skip(isSmall(page), 'a phone has one view')
  await openDesk(page)
  await openSheet(page)
  await choose(page, moon)
  await expect(stage(page, 'phone').getByText('Not placed yet')).toHaveCount(1)
  await expect(stage(page, 'desktop').getByText('Not placed yet')).toHaveCount(0)
})

test('lettering has no Pin', async ({ page }) => {
  await openDesk(page)
  await openSheet(page)
  await sheet(page).getByRole('button', { name: 'Lettering, stays put' }).click()
  await choose(page, moon)
  await expect(page.getByRole('toolbar').getByRole('button', { name: 'Describe' })).toBeVisible()
  await expect(page.getByRole('toolbar').getByRole('button', { name: 'Pin' })).toHaveCount(0)
})

test('a star is added at a press, to the view she is working in only', async ({ page }) => {
  const server = await openDesk(page)
  await openSheet(page)
  await sheet(page).getByRole('button', { name: 'Star 1' }).click()
  await expect(sheet(page)).toHaveCount(0)
  const id = (await picked(page))!
  await expect(page.locator(`[data-piece="${id}"]`)).toHaveCount(1)
  expect(server.uploads).toEqual([])
})

for (const [what, file, reason] of [
  ['a film', { ...moon, name: 'clip.mov', mimeType: 'video/quicktime' }, 'Only JPEG, PNG and WebP pictures can go on a Board.'],
  ['an iPhone photo that is still HEIC', { ...moon, name: 'IMG_1.HEIC', mimeType: '' }, /iPhone photo \(HEIC\)/],
  ['a file that only says it is a picture', { ...moon, buffer: Buffer.from('nothing') }, 'That file could not be opened as a picture.'],
] as const) {
  test(`${what} is refused in the sheet, and not sent`, async ({ page }) => {
    const server = await openDesk(page)
    await openSheet(page)
    await choose(page, file)
    await expect(sheet(page).getByRole('alert')).toContainText(reason)
    expect(server.uploads).toEqual([])
  })
}

test('a picture that does not arrive can be sent again as it was', async ({ page }) => {
  const server = await openDesk(page)
  await openSheet(page)
  server.fails = true
  await choose(page, moon)
  await expect(sheet(page).getByRole('alert')).toContainText('It didn’t arrive.')
  server.fails = false
  await sheet(page).getByRole('button', { name: 'Try again' }).click()
  await expect(sheet(page)).toHaveCount(0)
  expect(server.uploads).toHaveLength(1)
  expect(await picked(page)).toBeTruthy()
})
