import { expect, test } from '@playwright/test'
import { at, openDesk, spot, stage } from './desk.ts'
import { touch } from './touch.ts'

// Arranging the phone Board with fingers.

test.skip(({ hasTouch }) => !hasTouch, 'A mouse has its own tests')

const picked = '[data-picked]'

test('a phone shows the phone Board, and a tap brings up the tools', async ({ page }) => {
  await openDesk(page)
  await expect(stage(page, 'desktop')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Publish' })).toBeVisible()
  const moth = await at(page, 'phone', 80, 250)
  await page.touchscreen.tap(moth.x, moth.y)
  await expect(page.locator(picked)).toHaveAttribute('data-picked', 'home-moth')
  await expect(page.getByRole('toolbar', { name: 'Paper moths' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Publish' })).toHaveCount(0)
  const { width } = page.viewportSize()!
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
})

test.describe('with real touches', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Real touches exist only in Chromium')

  test('a swipe that starts on a piece scrolls, and picks nothing', async ({ page }) => {
    await openDesk(page, '/edit?board=puppets')
    const from = await at(page, 'phone', 195, 640)
    await touch(page, { from, to: { x: from.x, y: from.y - 300 } })
    await expect.poll(async () => (await at(page, 'phone', 195, 640)).y).toBeLessThan(from.y - 100)
    await expect(page.locator(picked)).toHaveCount(0)
    expect(await spot(page, 'phone', 'puppets-garden')).toMatchObject({ x: 140, y: 620 })
  })

  for (const [how, holdMs, by] of [
    ['held still', 450, { x: 30, y: 60 }],
    ['pulled sideways', 0, { x: 70, y: 10 }],
  ] as const) {
    test(`a piece ${how} is lifted and goes with the finger`, async ({ page }) => {
      const server = await openDesk(page)
      const from = await at(page, 'phone', 80, 250)
      await touch(page, { from, to: { x: from.x + by.x, y: from.y + by.y }, holdMs })
      const { x, y } = await spot(page, 'phone', 'home-moth')
      expect(x).toBeGreaterThan(130 + (by.x / from.unit) * 0.8)
      expect(y).toBeGreaterThan(260 + (by.y / from.unit) * 0.8)
      await expect.poll(() => server.saves).toBe(1)
    })
  }

  test('two fingers resize and turn the piece that is picked', async ({ page }) => {
    await openDesk(page)
    const [a, b] = [await at(page, 'phone', 80, 260), await at(page, 'phone', 180, 260)]
    await page.touchscreen.tap(a.x, a.y)
    await expect(page.locator(picked)).toHaveCount(1)
    const browser = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number; id: number }[]) =>
      browser.send('Input.dispatchTouchEvent', { type, touchPoints })
    const one = { x: a.x, y: a.y, id: 1 }
    await send('touchStart', [one])
    await send('touchStart', [one, { x: b.x, y: b.y, id: 2 }])
    for (let step = 1; step <= 8; step++) {
      // From beside the first finger to below it, half as far again.
      const angle = (step / 8) * (Math.PI / 2)
      const reach = (b.x - a.x) * (1 + step / 16)
      await send('touchMove', [one, { x: a.x + reach * Math.cos(angle), y: a.y + reach * Math.sin(angle), id: 2 }])
      await page.waitForTimeout(16)
    }
    await send('touchEnd', [])
    const { width, turn } = await spot(page, 'phone', 'home-moth')
    expect(width).toBeCloseTo(300, -1)
    expect(turn).toBeCloseTo(86, -1)
  })
})
