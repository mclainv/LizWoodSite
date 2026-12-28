import { expect, test } from '@playwright/test'
import { piece } from './board.ts'
import { touch } from './touch.ts'

test.skip(({ hasTouch }) => !hasTouch, 'Touch screens')

test('a tap on an Item opens its link', async ({ page }) => {
  await page.goto('/puppets')
  await page.waitForLoadState('networkidle')
  await page.getByRole('link', { name: 'A garden at night' }).tap()
  await expect(page).toHaveURL("/puppets/night's-garden")
})

test('a tap on a Pin unpins its Item, which opens nothing', async ({ page }) => {
  await page.goto('/puppets')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Unpin A garden at night' }).tap()
  await expect(piece(page, 'puppets-garden')).toHaveCount(0)
  await expect(page).toHaveURL('/puppets')
})

test('a finger that drags across an Item scrolls the Board and leaves the Item where it was', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Real swipes exist only in Chromium')
  await page.setViewportSize({ width: 390, height: 600 })
  await page.goto('/puppets')
  await page.waitForLoadState('networkidle')
  /** Where the Item is on the page, however far it has scrolled. */
  const onPage = () =>
    piece(page, 'puppets-moth').evaluate((element) => {
      const { x, y } = element.getBoundingClientRect()
      return [x + window.scrollX, y + window.scrollY]
    })
  const before = await onPage()

  await touch(page, { from: { x: 195, y: 300 }, to: { x: 195, y: 60 } }) // starts on the moths
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50)

  expect(await onPage()).toEqual(before)
  await expect(page).toHaveURL('/puppets')
})
