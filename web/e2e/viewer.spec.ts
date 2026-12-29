// Night's Garden has four pictures in its Gallery, the Description among them.
import { expect, test, type Page } from '@playwright/test'
import { open, windowSize } from './visit.ts'
import { touch } from './touch.ts'

const viewer = (page: Page) => page.getByRole('dialog', { name: "Night's Garden, full size" })
const shown = (page: Page) => viewer(page).getByRole('img')
const position = (page: Page) => viewer(page).getByRole('status')
const button = (page: Page, name: 'Close' | 'Previous picture' | 'Next picture') => viewer(page).getByRole('button', { name })
const picture = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true })
const NAMES = ['A garden at night', "Description of Night's Garden", 'A garden wall', 'A garden gate']

async function openAt(page: Page, name: string) {
  await open(page, "/puppets/night's-garden")
  await picture(page, name).click()
  await expect(viewer(page)).toBeVisible()
}

test('a press on a picture opens it large over the whole window, saying where it is', async ({ page }) => {
  await openAt(page, 'A garden wall')
  await expect(shown(page)).toHaveAccessibleName('A garden wall')
  await expect(position(page)).toHaveText('3 of 4')

  const { width, height } = await windowSize(page)
  const over = (await viewer(page).boundingBox())!
  expect([Math.round(over.width), Math.round(over.height)]).toEqual([width, height])
  await expect(viewer(page)).toHaveCSS('backdrop-filter', /blur/)
  const box = (await shown(page).boundingBox())!
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThanOrEqual(1)
  expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThanOrEqual(1)
  expect(box.width).toBeGreaterThan(width < 760 ? width - 2 : width / 2)
})

test('it steps through the Gallery by the arrows, and stops at both ends', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone swipes: the arrows are there for screen readers')
  await openAt(page, 'A garden at night')
  await expect(button(page, 'Previous picture')).toHaveAttribute('aria-disabled', 'true')
  for (const [i, name] of NAMES.entries()) {
    await expect(shown(page)).toHaveAccessibleName(name)
    await expect(position(page)).toHaveText(`${i + 1} of 4`)
    if (i < NAMES.length - 1) await button(page, 'Next picture').click()
  }
  await expect(button(page, 'Next picture')).toHaveAttribute('aria-disabled', 'true')
  await button(page, 'Previous picture').click()
  await expect(position(page)).toHaveText('3 of 4')
})

test('it steps by the arrow keys', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Keyboards')
  await openAt(page, 'A garden at night')
  await page.keyboard.press('ArrowLeft') // already the first
  await expect(position(page)).toHaveText('1 of 4')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(shown(page)).toHaveAccessibleName('A garden wall')
  await page.keyboard.press('ArrowLeft')
  await expect(position(page)).toHaveText('2 of 4')
})

test('the arrow keys still work after stepping to an end by an arrow', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Keyboards')
  await openAt(page, 'A garden wall')
  await button(page, 'Next picture').click()
  await expect(position(page)).toHaveText('4 of 4')
  await page.keyboard.press('ArrowLeft')
  await expect(position(page)).toHaveText('3 of 4')
})

test('the video is not among the pictures', async ({ page }) => {
  await open(page, '/puppets/moth-parade')
  await picture(page, 'Paper moths').click()
  await expect(page.getByRole('dialog', { name: 'Moth Parade, full size' }).getByRole('status')).toHaveText('2 of 2')
})

test('it takes the focus, and Escape closes it and gives the focus back', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Keyboards')
  await open(page, "/puppets/night's-garden")
  await picture(page, 'A garden wall').press('Enter')
  await expect(button(page, 'Close')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Escape')
  await expect(viewer(page)).toHaveCount(0)
  await expect(picture(page, 'A garden wall')).toBeFocused()
})

test('the close button closes it, and it opens again', async ({ page }) => {
  await openAt(page, 'A garden at night')
  await button(page, 'Close').click()
  await expect(viewer(page)).toHaveCount(0)
  await picture(page, 'A garden at night').click()
  await expect(viewer(page)).toBeVisible()
})

test('a press on the backdrop closes it, a press on the picture does not', async ({ page }) => {
  await openAt(page, 'A garden wall') // wide, so there is backdrop above and below it on any screen
  await shown(page).click()
  await expect(viewer(page)).toBeVisible()
  await page.mouse.click(20, 120) // above and beside the picture
  await expect(viewer(page)).toHaveCount(0)
  await expect(page).toHaveURL("/puppets/night's-garden")
})

test('the backdrop and the buttons show the pointing hand, the picture does not', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Pointers')
  await openAt(page, 'A garden at night')
  await expect(shown(page).locator('..')).toHaveCSS('cursor', /10 0, pointer/)
  await expect(button(page, 'Close')).toHaveCSS('cursor', /10 0, pointer/)
  await expect(button(page, 'Next picture')).toHaveCSS('cursor', /10 0, pointer/)
  await expect(shown(page)).toHaveCSS('cursor', /, auto$/)
})

test('the page behind it stays where it was', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Wheels')
  await open(page, "/puppets/night's-garden")
  await picture(page, 'A garden wall').click()
  const at = await page.evaluate(() => window.scrollY)
  await page.mouse.wheel(0, 600)
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => window.scrollY)).toBe(at)
})

test('leaving the page by the browser\u2019s back button takes the viewer with it', async ({ page }) => {
  await open(page, '/puppets')
  await page.getByRole('link', { name: 'A garden at night', exact: true }).click()
  await picture(page, 'A garden at night').click()
  await page.goBack()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shadow puppets')
})

test('a swipe steps to the next picture or the one before', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Real touches can only be made in a Chromium phone')
  await openAt(page, 'A garden at night')
  const { width, height } = await windowSize(page)
  const middle = { x: width / 2, y: height / 2 }
  const swipe = (by: number) => touch(page, { from: middle, to: { x: middle.x + by, y: middle.y } })

  await swipe(-150)
  await expect(position(page)).toHaveText('2 of 4')
  await swipe(-150)
  await expect(position(page)).toHaveText('3 of 4')
  await swipe(150)
  await expect(position(page)).toHaveText('2 of 4')
  await swipe(-30) // too short to count
  await expect(position(page)).toHaveText('2 of 4')
  // From the backdrop too, and without closing.
  await touch(page, { from: { x: width / 2 + 80, y: 90 }, to: { x: width / 2 - 80, y: 90 } })
  await expect(position(page)).toHaveText('3 of 4')
  await expect(viewer(page)).toBeVisible()
})

test('a tap on the backdrop closes it and reaches nothing underneath', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Touch')
  await openAt(page, 'A garden wall') // wide, so there is backdrop above and below it on any screen
  const { width, height } = await windowSize(page)
  await page.touchscreen.tap(width / 2, height - 90)
  await expect(viewer(page)).toHaveCount(0)
  await page.waitForTimeout(400) // the time a late click would take
  await expect(viewer(page)).toHaveCount(0)
  await expect(page).toHaveURL("/puppets/night's-garden")
})

test('its pictures do not slide for someone who asked for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openAt(page, 'A garden at night')
  await page.keyboard.press('ArrowRight')
  await expect(position(page)).toHaveText('2 of 4')
  await expect(shown(page)).toHaveCSS('animation-name', 'none')
})
