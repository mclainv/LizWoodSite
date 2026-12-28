import { expect, test, type Page } from '@playwright/test'
import { touch } from './touch.ts'

test.skip(({ browserName, hasTouch }) => browserName !== 'chromium' || !hasTouch, 'Real touches exist only in Chromium')

// Upright and short, so that the Board has to scroll. The touches are on bare paper.
test.use({ viewport: { width: 390, height: 400 } })

/** What the page itself is told about fingers and presses. */
async function listen(page: Page) {
  await page.evaluate(() => {
    const heard: string[] = []
    Object.assign(window, { heard })
    for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click'] as const)
      window.addEventListener(type, (e) => heard.push(`${type}:${(e as PointerEvent).pointerType}`), true)
  })
  return () => page.evaluate(() => (window as unknown as { heard: string[] }).heard)
}

test('a swipe up scrolls the page down', async ({ page }) => {
  await page.goto('/puppets')
  const heard = await listen(page)
  await touch(page, { from: { x: 30, y: 320 }, to: { x: 30, y: 120 } })
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50)
  // The browser took the finger over to scroll, as it does on a phone.
  expect(await heard()).toEqual(['pointerdown:touch', 'pointercancel:touch'])
})

test('a press and hold keeps the finger down, still, for the time asked', async ({ page }) => {
  await page.goto('/puppets')
  const heard = await listen(page)
  const pressed = page.evaluate(
    () =>
      new Promise<number>((done) => {
        let down = 0
        window.addEventListener('pointerdown', (e) => (down = e.timeStamp))
        window.addEventListener('pointerup', (e) => done(e.timeStamp - down))
      }),
  )
  await touch(page, { from: { x: 30, y: 130 }, holdMs: 600 })
  expect(await pressed).toBeGreaterThanOrEqual(600)
  expect(await heard()).not.toContain('pointercancel:touch')
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('a quick touch is a tap', async ({ page }) => {
  await page.goto('/puppets')
  const heard = await listen(page)
  await touch(page, { from: { x: 30, y: 130 } })
  await expect.poll(heard).toContain('click:touch')
})
