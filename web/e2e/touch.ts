import type { Page } from '@playwright/test'

type Point = { x: number; y: number }

/**
 * Puts a finger down, optionally holds it still, moves it, optionally keeps it
 * there, and lifts it. These are real touches: the browser itself decides
 * whether they scroll or tap. Points are measured from the top left of the screen.
 *
 * Two things only a real phone shows, so every touch line of the parity
 * checklist still needs a check on one. This works in Chromium alone, since
 * Playwright has no way to do it in WebKit. And holding does not bring up the
 * browser's own long-press menu, as it can on a phone.
 */
export async function touch(page: Page, gesture: { from: Point; to?: Point; holdMs?: number; stayMs?: number }) {
  const { from, to = from, holdMs = 0, stayMs = 0 } = gesture
  const browser = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) =>
    browser.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  try {
    await send('touchStart', [from])
    if (holdMs > 0) await page.waitForTimeout(holdMs)
    const steps = to === from ? 0 : 12
    for (let step = 1; step <= steps; step++) {
      const along = step / steps
      await send('touchMove', [{ x: from.x + (to.x - from.x) * along, y: from.y + (to.y - from.y) * along }])
      await page.waitForTimeout(16) // one frame, so it reads as a movement and not a jump
    }
    if (stayMs > 0) await page.waitForTimeout(stayMs)
    await send('touchEnd', [])
  } finally {
    await browser.detach()
  }
}
