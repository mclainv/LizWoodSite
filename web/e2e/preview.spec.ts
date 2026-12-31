// The Draft in the preview: the site's own pages, in a frame as large as a
// visitor's screen. The Editor's server is played by e2e/desk.ts, but the
// frame's page is the real one.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { click, openDesk } from './desk.ts'
import { signedIn } from './pass.ts'

const isSmall = (page: Page) => page.viewportSize()!.width < 700
const preview = (page: Page) => page.getByRole('dialog', { name: 'Preview' })
const site = (page: Page) => page.frameLocator('iframe[title="Your site"]')
const heading = (page: Page) => site(page).getByRole('heading', { level: 1 })
/** Opens the preview, and waits for the frame's page, which starts from nothing. */
async function openPreview(page: Page) {
  await page.getByRole('link', { name: 'Preview' }).click()
  await heading(page).waitFor({ state: 'attached' })
}
const screen = (page: Page, name: string) => preview(page).getByRole('button', { name, exact: true })
const address = (page: Page) => page.frames()[1]!.evaluate(() => window.location.pathname)
/** A press by where a thing is seen: Playwright's own click misses in a frame drawn smaller. */
async function press(page: Page, thing: Locator) {
  await thing.waitFor()
  const box = (await thing.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}
/** The browser's Back, which may be the frame's to follow: Playwright's waits for the page around it. */
const back = (page: Page) => page.evaluate(() => window.history.back())
/** The size the page in the frame takes its window to be. */
const windowSize = (page: Page) => page.frames()[1]!.evaluate(() => [window.innerWidth, window.innerHeight])

test('the page being worked on is shown with its Unfinished Project', async ({ page }) => {
  await openDesk(page, '/edit?board=puppets', { live: true })
  await openPreview(page)
  await expect(heading(page)).toHaveText('Shadow puppets')
  expect(await address(page)).toBe('/edit/preview/puppets')
  await expect(site(page).locator('[data-piece="puppets-harbor"]')).toHaveCount(1)
  await expect(preview(page).getByText('Unfinished Projects show here, but not to visitors.')).toBeVisible()
})

test('a change is there at once, even one that is not saved yet', async ({ page }) => {
  const server = await openDesk(page)
  server.fails = true
  const view = isSmall(page) ? 'phone' : 'desktop'
  await (isSmall(page) ? click(page, view, 130, 260) : click(page, view, 420, 400))
  await page.keyboard.press('Shift+ArrowRight')
  await openPreview(page)
  const moved = isSmall(page) ? /--px: ?140/ : /--dx: ?430/
  await expect(site(page).locator('[data-piece="home-moth"]')).toHaveAttribute('style', moved)
})

test('its links stay in the preview, to a Project that lacks nearly everything and back', async ({ page }) => {
  await openDesk(page, '/edit?board=puppets')
  await openPreview(page)
  await site(page).locator('[data-piece="puppets-harbor"] a').press('Enter')
  await expect(heading(page)).toHaveText(/Glass Harbor/)
  await expect(heading(page).getByText('Glass Harbor').last()).toBeVisible() // typed, for want of a title picture
  expect(await address(page)).toBe('/edit/preview/puppets/glass-harbor')
  await expect(site(page).locator('[data-entry]')).toHaveCount(1)
  // The link took the focus, for which WebKit scrolls whatever around the frame it can.
  await expect(preview(page).locator('iframe')).toBeInViewport({ ratio: 0.99 })

  await press(page, site(page).getByRole('button', { name: 'Explore' }))
  const menu = site(page).getByRole('dialog', { name: 'Menu' })
  await expect(menu.getByRole('link', { name: 'Glass Harbor' })).toHaveAttribute('aria-current', 'page')
  // Opened in a new tab, they stay in the preview too.
  for (const link of await menu.getByRole('link').all()) await expect(link).toHaveAttribute('href', /^\/edit\/preview(\/|$)/)
  await menu.getByRole('link', { name: 'About' }).press('Enter')
  await expect(heading(page)).toHaveText('About')
  expect(await address(page)).toBe('/edit/preview/about')

  // Back goes back in the frame first, as it would for a visitor, and then closes the preview.
  await back(page)
  await expect(heading(page)).toHaveText(/Glass Harbor/)
  await back(page)
  await expect(heading(page)).toHaveText('Shadow puppets')
  await back(page)
  await expect(preview(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/edit\?board=puppets$/)
})

test('each screen has its size and its Arrangement, and all of it fits', async ({ page }) => {
  await openDesk(page)
  await openPreview(page)
  await expect(screen(page, isSmall(page) ? 'Phone' : 'Laptop')).toHaveAttribute('aria-pressed', 'true')
  await page.frames()[1]!.evaluate(() => Object.assign(window, { sameVisit: true }))
  for (const [name, width, height, arrangement] of [
    ['Laptop', 1440, 860, 'desktop'],
    ['Phone', 390, 780, 'phone'],
    ['Tablet', 820, 1100, 'phone'],
    ['Phone, sideways', 844, 390, 'desktop'],
  ] as const) {
    await screen(page, name).click()
    await expect.poll(() => windowSize(page)).toEqual([width, height])
    // Only a laptop's scroll bar takes some of that. The browsers of these tests show none.
    await expect(site(page).locator('html')).toHaveCSS('scrollbar-width', name === 'Laptop' ? 'auto' : 'none')
    await expect(site(page).locator(`[data-piece="home-star-${arrangement}"]`)).toBeVisible()
    await expect(site(page).locator(`[data-piece="home-star-${arrangement === 'phone' ? 'desktop' : 'phone'}"]`)).toBeHidden()
    const { width: across, height: down } = page.viewportSize()!
    const frame = (await preview(page).locator('iframe').boundingBox())!
    expect(frame.x).toBeGreaterThanOrEqual(0)
    expect(frame.x + frame.width).toBeLessThanOrEqual(across)
    expect(frame.y + frame.height).toBeLessThanOrEqual(down)
    expect(frame.width / frame.height).toBeCloseTo(width / height, 2)
  }
  // Another screen is the same visit, turned or made wider.
  expect(await page.frames()[1]!.evaluate(() => 'sameVisit' in window)).toBe(true)
})

test('it is worked as a visitor works it: an Item is unpinned, and dragged by the mouse', async ({ page }) => {
  await openDesk(page)
  await openPreview(page)
  const moon = site(page).locator('[data-piece="home-moon"]')
  if (!isSmall(page)) {
    const before = (await moon.boundingBox())!
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2)
    await page.mouse.down()
    await page.mouse.move(before.x + before.width / 2 + 60, before.y + before.height / 2 + 30, { steps: 4 })
    await page.mouse.up()
    const after = (await moon.boundingBox())!
    // By as much as the mouse, however much smaller the page is drawn.
    expect(Math.abs(after.x - before.x - 60)).toBeLessThan(2)
    expect(Math.abs(after.y - before.y - 30)).toBeLessThan(2)
  }
  await press(page, moon.getByRole('button', { name: 'Unpin A paper moon' }))
  await expect(moon).toHaveCount(0)
})

test('closing it leads back to the place it was opened from', async ({ page }) => {
  await openDesk(page, '/edit?project=p-boats')
  await openPreview(page)
  await expect(heading(page)).toHaveText('Paper Boats')
  await preview(page).getByRole('button', { name: 'Close preview' }).click()
  await expect(preview(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/edit\?project=p-boats$/)
})

test('in a tab of its own it shows the Draft that is saved', async ({ page }) => {
  await page.setExtraHTTPHeaders(await signedIn())
  await page.goto('/edit/preview/puppets/glass-harbor')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Glass Harbor/)
  await expect(page).toHaveURL('/edit/preview/puppets/glass-harbor')
})

test('someone not signed in is sent to the Editor, which shows them nothing', async ({ page }) => {
  await page.goto('/edit/preview/puppets/glass-harbor')
  await expect(page.getByRole('alert')).toContainText('Forbidden')
  await expect(page).toHaveURL('/edit')
  await expect(page.getByText('Glass Harbor')).toHaveCount(0)
})
