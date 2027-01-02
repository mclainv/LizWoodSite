// What a visitor with a finger does on a Board.
import { expect, test, type Page } from '@playwright/test'
import { boxOf, expectBox, piece, pieceAt, type Box } from './board.ts'
import { touch } from './touch.ts'

test.skip(({ hasTouch }) => !hasTouch, 'Touch screens')

// As wide as the phone Board, so that a Board unit is a pixel. Home doesn't
// scroll in it, and the Category's Board, 1061 tall, does.
const UPRIGHT = { width: 390, height: 700 }
test.use({ viewport: UPRIGHT })
/** The phone held sideways: 0.4535 px to the unit, and the Board starts 81.9 from the left. */
const SIDEWAYS = { width: 844, height: 390 }

// Home, upright
/** A point of the moths that nothing covers, and the middle of their Pin. */
const ON_MOTH = { x: 70, y: 290 }
const MOTH_PIN = { x: 126, y: 200 }
/** In the box round the moon but outside the moon itself, with the moths underneath. */
const PAST_MOON = { x: 190, y: 275 }

const moved = ([x, y, width, height]: Box, dx: number, dy: number): Box => [x + dx, y + dy, width, height]

async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
}
const scrolled = (page: Page) => page.evaluate(() => window.scrollY)

test.describe('a tap', () => {
  test('on an Item opens its link', async ({ page }) => {
    await open(page, '/puppets')
    await page.getByRole('link', { name: 'A garden at night' }).tap()
    await expect(page).toHaveURL("/puppets/night's-garden")
  })

  test('on a Pin unpins its Item, which opens nothing', async ({ page }) => {
    await open(page, '/puppets')
    await page.getByRole('button', { name: 'Unpin A garden at night' }).tap()
    await expect(piece(page, 'puppets-garden')).toHaveCount(0)
    await expect(page).toHaveURL('/puppets')
  })

  test('beside a small Pin unpins too, within 44 px of room, and further off opens the Item', async ({ page }) => {
    await page.setViewportSize(SIDEWAYS)
    await open(page, '/')
    // The Pin is drawn 18 px wide, its middle at 269.5, 140.7.
    await page.touchscreen.tap(269.5 + 18, 140.7 + 14)
    await expect(piece(page, 'home-moth')).toHaveCount(0)
    await expect(page).toHaveURL('/')

    await page.reload()
    await page.waitForLoadState('networkidle')
    await page.touchscreen.tap(269.5 + 18, 140.7 + 30)
    await expect(page).toHaveURL('/puppets/moth-parade')
  })

  test('on a see-through part goes to what can be seen there', async ({ page }) => {
    await open(page, '/')
    expect(await pieceAt(page, PAST_MOON.x, PAST_MOON.y)).toBe('home-moon')
    await page.touchscreen.tap(PAST_MOON.x, PAST_MOON.y)
    await expect(page).toHaveURL('/puppets/moth-parade')
  })

  test('on paper just beside a Label opens it', async ({ page }) => {
    await page.setViewportSize(SIDEWAYS)
    await open(page, '/')
    await page.touchscreen.tap(272, 290.2 + 19) // the Label ends 16 px below its middle
    await expect(page).toHaveURL('/puppets')
  })

  test('on the Header works, and on bare paper does nothing', async ({ page }) => {
    await open(page, '/')
    await page.touchscreen.tap(350, 480)
    await page.getByRole('button', { name: 'Explore' }).tap()
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
    await expect(page).toHaveURL('/')
  })
})

test.describe('with real touches', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Real touches exist only in Chromium')

  // The middle of the moths' Pin is at 199, 182.
  for (const [what, from] of [['an Item', { x: 100, y: 300 }], ['a Pin', { x: 199, y: 182 }]] as const) {
    test(`a swipe that starts on ${what} scrolls the Board and moves nothing`, async ({ page }) => {
      await open(page, '/puppets')
      /** Where the Item is on the page, however far it has scrolled. */
      const onPage = () =>
        piece(page, 'puppets-moth').evaluate((element) => {
          const { x, y } = element.getBoundingClientRect()
          return [x + window.scrollX, y + window.scrollY]
        })
      const before = await onPage()

      await touch(page, { from, to: { x: from.x, y: 30 } })
      await expect.poll(() => scrolled(page)).toBeGreaterThan(50)

      expect(await onPage()).toEqual(before)
      await expect(page).toHaveURL('/puppets')
      await expect(piece(page, 'puppets-moth')).toBeVisible()
    })
  }

  for (const [what, from] of [['its picture', ON_MOTH], ['its Pin', MOTH_PIN]] as const) {
    test(`an Item held still by ${what} goes with the finger, its Pin too`, async ({ page }) => {
      await open(page, '/')
      const item = await boxOf(piece(page, 'home-moth'))
      const pin = await boxOf(page.getByRole('button', { name: 'Unpin Paper moths' }))
      await touch(page, { from, to: { x: from.x + 60, y: from.y + 150 }, holdMs: 400 })

      await expectBox(piece(page, 'home-moth'), moved(item, 60, 150))
      await expectBox(page.getByRole('button', { name: 'Unpin Paper moths' }), moved(pin, 60, 150))
      await expect(page).toHaveURL('/')
      expect(await scrolled(page)).toBe(0)
    })
  }

  test('an Item pulled sideways goes with the finger at once', async ({ page }) => {
    await open(page, '/puppets') // where a swipe would scroll
    const [x, y] = await boxOf(piece(page, 'puppets-moth'))
    await touch(page, { from: { x: 100, y: 300 }, to: { x: 220, y: 320 } })
    const [x2, y2] = await boxOf(piece(page, 'puppets-moth'))
    // A little of the way goes on telling it from a swipe.
    expect(x2 - x).toBeGreaterThan(90)
    expect(x2 - x).toBeLessThanOrEqual(120)
    expect(y2 - y).toBeGreaterThan(10)
    expect(await scrolled(page)).toBe(0)
    await expect(page).toHaveURL('/puppets')
  })

  test('on a sideways phone, where nothing scrolls, a pull any way moves an Item', async ({ page }) => {
    await page.setViewportSize(SIDEWAYS)
    await open(page, '/')
    const [x, y] = await boxOf(piece(page, 'home-moth'))
    await touch(page, { from: { x: 230, y: 190 }, to: { x: 232, y: 310 } })
    const [x2, y2] = await boxOf(piece(page, 'home-moth'))
    expect(y2 - y).toBeGreaterThan(90)
    expect(Math.abs(x2 - x)).toBeLessThan(5)
    await expect(page).toHaveURL('/')
  })

  test('a see-through part lifts what can be seen there', async ({ page }) => {
    await open(page, '/')
    const [moth, moon] = [await boxOf(piece(page, 'home-moth')), await boxOf(piece(page, 'home-moon'))]
    await touch(page, { from: PAST_MOON, to: { x: PAST_MOON.x - 30, y: PAST_MOON.y + 100 }, holdMs: 400 })
    await expectBox(piece(page, 'home-moth'), moved(moth, -30, 100))
    await expectBox(piece(page, 'home-moon'), moon)
  })

  test('a lifted Item comes above everything', async ({ page }) => {
    await open(page, '/')
    expect(await pieceAt(page, 205, 300)).toBe('home-moon')
    await touch(page, { from: ON_MOTH, to: { x: ON_MOTH.x, y: ON_MOTH.y - 3 }, holdMs: 400 })
    expect(await pieceAt(page, 205, 300)).toBe('home-moth')
  })

  test('holding an Item and letting go opens nothing, and the next tap does', async ({ page }) => {
    await open(page, '/')
    const item = await boxOf(piece(page, 'home-moth'))
    await touch(page, { from: ON_MOTH, holdMs: 400 })
    await expectBox(piece(page, 'home-moth'), item)
    await expect(page).toHaveURL('/')
    await touch(page, { from: ON_MOTH })
    await expect(page).toHaveURL('/puppets/moth-parade')
  })

  test('an Item let go past the edge slides back until its middle is on the Board', async ({ page }) => {
    await open(page, '/')
    const [, , width, height] = await boxOf(piece(page, 'home-moth'))
    // From 130, 260 its middle would go to -10, 290.
    await touch(page, { from: { x: 150, y: 290 }, to: { x: 10, y: 320 }, holdMs: 400 })
    await expectBox(piece(page, 'home-moth'), [-width / 2, 290 - height / 2, width, height])
  })

  test('a held Item near the bottom of the screen scrolls the Board along, and near the top back', async ({ page }) => {
    await open(page, '/puppets')
    const down = touch(page, { from: { x: 100, y: 300 }, to: { x: 100, y: 690 }, holdMs: 400, stayMs: 1200 })
    await expect.poll(() => scrolled(page)).toBeGreaterThanOrEqual(361) // as far as it goes: 1061.5 less 700
    await down
    // Its middle was 40 above the finger and 95 to the right of it, and still is.
    const [x, y, width, height] = await boxOf(piece(page, 'puppets-moth'))
    expect([x + width / 2, y + height / 2].map(Math.round)).toEqual([195, 650])

    await touch(page, { from: { x: 100, y: 690 }, to: { x: 100, y: 5 }, holdMs: 400, stayMs: 1000 })
    expect(await scrolled(page)).toBe(0)
  })

  test('a finger whose lifting was never told does not stop the next one', async ({ page }) => {
    await open(page, '/')
    // As when a phone shows something of its own in the middle of a drag.
    await page.evaluate(() => {
      const lose = (event: Event) => event.stopImmediatePropagation()
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(type, lose, true)
      Object.assign(window, { tellAgain: () => ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => window.removeEventListener(type, lose, true)) })
    })
    await touch(page, { from: ON_MOTH, to: { x: ON_MOTH.x + 20, y: ON_MOTH.y }, holdMs: 400 })
    await page.evaluate(() => (window as unknown as { tellAgain: () => void }).tellAgain())
    await touch(page, { from: { x: 250, y: 360 }, to: { x: 250, y: 460 }, holdMs: 400 }) // the moon
    await expect.poll(async () => (await boxOf(piece(page, 'home-moon')))[1]).toBeGreaterThan(330)
    await expect(piece(page, 'home-moth')).not.toHaveAttribute('data-held')
  })

  test('two fingers, which zoom, lift nothing', async ({ page }) => {
    await open(page, '/')
    const item = await boxOf(piece(page, 'home-moth'))
    const browser = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number; id: number }[]) =>
      browser.send('Input.dispatchTouchEvent', { type, touchPoints })
    const one = { ...ON_MOTH, id: 1 }
    await send('touchStart', [one])
    await send('touchStart', [one, { x: 200, y: 500, id: 2 }])
    await page.waitForTimeout(400)
    await send('touchMove', [{ ...one, x: one.x + 40 }, { x: 200, y: 500, id: 2 }])
    await send('touchEnd', [])
    await expectBox(piece(page, 'home-moth'), item)
    await expect(page).toHaveURL('/')
  })
})
