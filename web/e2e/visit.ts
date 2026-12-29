// What the tests of the menu, the Project pages and the viewer share.
import type { Page } from '@playwright/test'

/** Opens a page and waits until it can be worked, leaving a mark that a reload would wipe. */
export async function open(page: Page, path: string) {
  await page.goto(path)
  // Until React has taken the page up, a press does nothing. Not `networkidle`:
  // WebKit does not always get there on a page with a video.
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('[data-menu-edge]') ?? {}).some((key) => key.startsWith('__reactProps')),
  )
  await page.evaluate(() => Object.assign(window, { sameVisit: true }))
}

export const sameVisit = (page: Page) => page.evaluate(() => 'sameVisit' in window)

export const explore = (page: Page) => page.getByRole('button', { name: 'Explore' })
export const menu = (page: Page) => page.getByRole('dialog', { name: 'Menu' })
/** The address changes before the next page is drawn, so this is what says it has been. */
export const heading = (page: Page) => page.getByRole('heading', { level: 1 })
export const windowSize = (page: Page) => page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }))
