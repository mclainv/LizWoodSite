// Unpinning, the fall, and what a visit remembers.
import { expect, test, type Page } from '@playwright/test'
import { boxOf, expectBox, piece, pieceAt, type Box } from './board.ts'

test.skip(({ isMobile }) => isMobile, 'Worked by mouse; taps are in finger.spec.ts')

// Home at 1500 by 860, where a Board unit is a pixel.
const MOTH: Box = [263.39, 289.78, 313.22, 220.44]
const MOTH_PIN: Box = [392.38, 288.87, 42.69, 42.69]
const ON_MOTH = { x: 300, y: 340 }

// The fall: 0.1 s still, then 632.65 units a second, each second (620 units in 1.4 s).
// So it has dropped 79.08 units half a second after the pause, and 316.33 a second after it.

const moved = ([x, y, width, height]: Box, dx: number, dy: number): Box => [x + dx, y + dy, width, height]

const unpin = (page: Page, name: string) => page.getByRole('button', { name: `Unpin ${name}` }).click()

async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => Object.assign(window, { sameVisit: true }))
}

/**
 * Where the box of a falling Item and of its Pin are at each of these
 * milliseconds after the Pin was pressed. The animation's clock is wound to each
 * in turn and read at once, so this machine's speed does not come into it.
 */
const fallAt = (page: Page, id: string, times: number[]) =>
  piece(page, id).evaluate((element, times) => {
    const fall = element.getAnimations()[0]!
    const box = (of: Element): Box => {
      const { x, y, width, height } = of.getBoundingClientRect()
      return [x, y, width, height]
    }
    return times.map((ms) => {
      fall.currentTime = ms
      return { item: box(element), pin: box(element.querySelector('button')!) }
    })
  }, times)

/** Stops the clock of a falling Item, past its pause, so that it stays put. */
const holdFall = (page: Page, id: string, ms: number) =>
  piece(page, id).evaluate((element, ms) => {
    const fall = element.getAnimations()[0]!
    fall.pause()
    fall.currentTime = ms
  }, ms)

const expectClose = (box: Box, expected: Box) => {
  for (const [i, n] of expected.entries()) expect(Math.abs(box[i]! - n), `${box.join()} is not ${expected.join()}`).toBeLessThanOrEqual(1)
}

test('an unpinned Item pauses, then falls straight down gathering speed, its Pin with it', async ({ page }) => {
  await open(page, '/')
  await unpin(page, 'Paper moths')

  const [still, half, whole] = await fallAt(page, 'home-moth', [95, 600, 1100])
  for (const [seen, dropped] of [[still, 0], [half, 79.08], [whole, 316.33]] as const) {
    expectClose(seen!.item, moved(MOTH, 0, dropped))
    expectClose(seen!.pin, moved(MOTH_PIN, 0, dropped))
  }
  await expect(page).toHaveURL('/') // a Pin does not open the Item's link
  await expectBox(piece(page, 'home-label'), [300, 604, 240, 72])
})

test('it is gone as its top leaves the window, 1.44 s after the Pin is pressed', async ({ page }) => {
  await open(page, '/')
  // Its Pin is its top, 571 units above the bottom: 0.1 s and then 1.344 s.
  const took = page.evaluate(
    () =>
      new Promise<number>((done) => {
        let pressed = 0
        window.addEventListener('click', (event) => (pressed = event.timeStamp), true)
        new MutationObserver((_, observer) => {
          if (document.querySelector('[data-piece="home-moth"]')) return
          observer.disconnect()
          done(performance.now() - pressed)
        }).observe(document.body, { childList: true, subtree: true })
      }),
  )
  await unpin(page, 'Paper moths')
  expect(await took).toBeGreaterThan(1400)
  expect(await took).toBeLessThan(2500) // a busy machine is slow to draw the last frame
  await expect(piece(page, 'home-moon')).toBeVisible()
})

test('the fall is as fast in Board units on a small window, and goes to the bottom of the window', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 700 }) // 0.5333 px to the unit, the Board 120.67 down
  await open(page, '/')
  await unpin(page, 'Paper moths')

  // The Pin's top starts 425 px above the bottom of the window, so the fall takes 1.688 s in all.
  const [half, end] = await fallAt(page, 'home-moth', [600, 1686])
  expectClose(half!.item, [140.47, 317.39, 167.05, 117.57]) // 42.18 px below its place
  expect(end!.pin[1]).toBeGreaterThan(697)
  expect(end!.pin[1]).toBeLessThanOrEqual(700)
})

test('several Items fall at once, each at that one speed', async ({ page }) => {
  await open(page, '/puppets')
  const [garden, boats] = [await boxOf(piece(page, 'puppets-garden')), await boxOf(piece(page, 'puppets-boats'))]
  await unpin(page, 'A garden at night')
  await holdFall(page, 'puppets-garden', 600)
  await unpin(page, 'Paper boats')
  await holdFall(page, 'puppets-boats', 600)

  await expectBox(piece(page, 'puppets-garden'), moved(garden, 0, 79.08))
  await expectBox(piece(page, 'puppets-boats'), moved(boats, 0, 79.08))
  await expect(piece(page, 'puppets-moth')).toBeVisible()
})

test('a falling Item cannot be dragged or opened', async ({ page }) => {
  await open(page, '/')
  await unpin(page, 'Paper moths')
  await holdFall(page, 'home-moth', 600) // 79 units down
  const at = { x: ON_MOTH.x, y: ON_MOTH.y + 79 }

  expect(await pieceAt(page, at.x, at.y)).toBeUndefined()
  await page.mouse.click(at.x, at.y)
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  await page.mouse.move(at.x + 100, at.y, { steps: 3 })
  await page.mouse.up()

  await expectBox(piece(page, 'home-moth'), moved(MOTH, 0, 79.08))
  await expect(page).toHaveURL('/')
})

test('a Pin can be pressed from the keyboard', async ({ page }) => {
  await open(page, '/')
  await page.getByRole('button', { name: 'Unpin Paper moths' }).press('Enter')
  await expect(piece(page, 'home-moth')).toHaveCount(0)
})

test('leaving a Board and coming back restores what Liz made', async ({ page }) => {
  await open(page, '/')
  await unpin(page, 'A paper moon')
  await page.mouse.move(ON_MOTH.x, ON_MOTH.y)
  await page.mouse.down()
  await page.mouse.move(ON_MOTH.x, ON_MOTH.y - 100)
  await page.mouse.up()
  await expect(piece(page, 'home-moon')).toHaveCount(0)

  await page.getByRole('link', { name: 'Shadow puppets' }).click()
  // Wait for that Board to be drawn: the address changes first, and going back
  // before then never leaves this one.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shadow puppets')
  await page.goBack()

  await expectBox(piece(page, 'home-moth'), MOTH)
  await expect(piece(page, 'home-moon')).toBeVisible()
  expect(await page.evaluate(() => 'sameVisit' in window)).toBe(true)

  // A reload brings back what has fallen since.
  await unpin(page, 'A paper moon')
  await expect(piece(page, 'home-moon')).toHaveCount(0)
  await page.reload()
  await expectBox(piece(page, 'home-moth'), MOTH)
  await expect(piece(page, 'home-moon')).toBeVisible()
})

test('the logo resets Home, and leads there from another Board', async ({ page }) => {
  await open(page, '/')
  await unpin(page, 'A paper moon')
  await page.mouse.move(ON_MOTH.x, ON_MOTH.y)
  await page.mouse.down()
  await page.mouse.move(ON_MOTH.x, ON_MOTH.y - 100)
  await page.mouse.up()
  await expect(piece(page, 'home-moon')).toHaveCount(0)

  await page.getByRole('link', { name: 'Liz Wood' }).click()
  await expectBox(piece(page, 'home-moth'), MOTH)
  await expect(piece(page, 'home-moon')).toBeVisible()

  await page.getByRole('link', { name: 'Shadow puppets' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shadow puppets')
  await page.getByRole('link', { name: 'Liz Wood' }).click()
  await expect(page).toHaveURL('/')
  await expect(piece(page, 'home-moth')).toBeVisible()
  expect(await page.evaluate(() => 'sameVisit' in window)).toBe(true)
})

test('turning the screen keeps fallen Items gone, and each Arrangement its own moves', async ({ page }) => {
  // The moths' usual places: on the desktop Board at 1500 by 860, and on the
  // phone Board in a 600 by 860 window, at 1.5385 px to the unit.
  const upright: Box = [39.37, 286.95, 321.25, 226.09]
  await open(page, '/')
  await unpin(page, 'A paper moon')
  await expect(piece(page, 'home-moon')).toHaveCount(0)
  await page.mouse.move(ON_MOTH.x, ON_MOTH.y)
  await page.mouse.down()
  await page.mouse.move(ON_MOTH.x + 150, ON_MOTH.y + 90, { steps: 3 })
  await page.mouse.up()

  await page.setViewportSize({ width: 600, height: 860 })
  await expectBox(piece(page, 'home-moth'), upright)
  await expect(piece(page, 'home-moon')).toHaveCount(0)
  await page.mouse.move(100, 380)
  await page.mouse.down()
  await page.mouse.move(140, 440, { steps: 3 })
  await page.mouse.up()
  await expectBox(piece(page, 'home-moth'), moved(upright, 40, 60))

  await page.setViewportSize({ width: 1500, height: 860 })
  await expectBox(piece(page, 'home-moth'), moved(MOTH, 150, 90))
  await expect(piece(page, 'home-moon')).toHaveCount(0)

  await page.setViewportSize({ width: 600, height: 860 })
  await expectBox(piece(page, 'home-moth'), moved(upright, 40, 60))
})

test('an Item falling on an upright screen adds nothing to scroll', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 700 }) // the Board is 1633 tall, so there is scrolling already
  await open(page, '/puppets')
  const height = () => page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])
  const before = await height()
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await unpin(page, 'Paper boats')
  await holdFall(page, 'puppets-boats', 900)
  expect(await height()).toEqual(before)
})
