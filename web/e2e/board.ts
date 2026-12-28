// What the Board tests share. Numbers are worked out by hand from
// test-site/draft.ts, in Board units.
import { expect, type Locator, type Page } from '@playwright/test'

/** Left, top, width and height. */
export type Box = [number, number, number, number]

/** How a screen draws a Board: px to the unit, and where the Board starts. */
export type Screen = { name: string; width: number; height: number; unit: number; left: number }

export const piece = (page: Page, id: string) => page.locator(`[data-piece="${id}"]`)

/** What a box on the Board comes to on a screen. */
export const onScreen = ({ unit, left }: Screen, [x, y, width, height]: Box): Box => [
  left + unit * x,
  unit * y,
  unit * width,
  unit * height,
]

export const boxOf = (locator: Locator): Promise<Box> =>
  locator.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return [x, y, width, height]
  })

/** To within a pixel: browsers snap boxes to the screen's own pixels. */
export async function expectBox(locator: Locator, expected: Box) {
  await expect
    .poll(async () => (await boxOf(locator)).map((n, i) => (Math.abs(n - expected[i]!) <= 1 ? expected[i] : n)))
    .toEqual(expected)
}

/** The piece a click at this point of the window would reach. */
export const pieceAt = (page: Page, x: number, y: number) =>
  page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('[data-piece]')?.getAttribute('data-piece'), [x, y])
