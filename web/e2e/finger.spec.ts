import { expect, test } from '@playwright/test'
import { piece } from './board.ts'
import { touch } from './touch.ts'

test.skip(({ browserName, hasTouch }) => browserName !== 'chromium' || !hasTouch, 'Real touches exist only in Chromium')

test('a finger that drags across an Item scrolls the Board and leaves the Item where it was', async ({ page }) => {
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
