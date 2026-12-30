import { expect, test } from '@playwright/test'
import { at, click, drag, handle, openDesk, spot, stage } from './desk.ts'

// Arranging a Board with a mouse. Where things are is worked out by hand from
// test-site/draft.ts, in Board units.

test.skip(({ hasTouch }) => !!hasTouch, 'Fingers have their own tests')

const picked = '[data-picked]'

test('a press picks a piece, with its tools beside it and its twin outlined on the phone', async ({ page }) => {
  await openDesk(page)
  await click(page, 'desktop', 420, 400)
  await expect(page.locator(picked)).toHaveAttribute('data-picked', 'home-moth')
  await expect(stage(page, 'phone').locator('[data-twin="home-moth"]')).toBeVisible()

  const tools = page.getByRole('toolbar', { name: 'Paper moths' })
  await tools.getByRole('button', { name: 'Describe' }).click()
  await expect(page.getByRole('textbox')).toBeFocused()
  const piece = (await page.locator(picked).boundingBox())!
  for (const box of await stage(page, 'desktop').locator('[data-tools]').all()) {
    const { x, y, width, height } = (await box.boundingBox())!
    const apart = x >= piece.x + piece.width || x + width <= piece.x || y >= piece.y + piece.height || y + height <= piece.y
    expect(apart).toBe(true)
  }

  await click(page, 'desktop', 1000, 700)
  await expect(page.locator(picked)).toHaveCount(0)
})

test('a piece goes as far as the pointer does, in one step of undo', async ({ page }) => {
  const server = await openDesk(page)
  const before = await spot(page, 'desktop', 'home-moth')
  const from = await at(page, 'desktop', 400, 380)
  await drag(page, from, { x: 60, y: -33 })
  const after = await spot(page, 'desktop', 'home-moth')
  expect(after.x).toBeCloseTo(before.x + 60 / from.unit, 0)
  expect(after.y).toBeCloseTo(before.y - 33 / from.unit, 0)
  // The phone Board is arranged by itself.
  expect(await spot(page, 'phone', 'home-moth')).toMatchObject({ x: 130, y: 260 })
  await expect(page.getByLabel('Saving')).toHaveText('Saved to your Draft')
  await expect.poll(() => server.saves).toBe(1)

  await page.keyboard.press('Control+z')
  expect(await spot(page, 'desktop', 'home-moth')).toEqual(before)
  await page.getByRole('button', { name: 'Redo' }).click()
  expect(await spot(page, 'desktop', 'home-moth')).toEqual(after)
  await expect.poll(() => server.saves).toBe(3)
})

test('a corner resizes, with the opposite corner still', async ({ page }) => {
  await openDesk(page, '/edit?board=puppets')
  await click(page, 'desktop', 1150, 400) // the boats: 340 by 170, upright
  const corner = await handle(page, 'bottom right')
  await drag(page, corner, { x: 40, y: 20 })
  const { x, y, width } = await spot(page, 'desktop', 'puppets-boats')
  expect(width).toBeGreaterThan(350)
  expect(x - width / 2).toBeCloseTo(980, 0)
  expect(y - width / 4).toBeCloseTo(315, 0)
})

test('the round handle turns, and stops upright', async ({ page }) => {
  await openDesk(page, '/edit?board=puppets')
  await click(page, 'desktop', 1150, 400)
  const centre = await at(page, 'desktop', 1150, 400)
  const from = await handle(page, 'turn')
  // From below the piece to its left: a quarter turn.
  await drag(page, from, { x: centre.x - 100 - from.x, y: centre.y - from.y })
  expect((await spot(page, 'desktop', 'puppets-boats')).turn).toBeCloseTo(90, 0)
  const again = await handle(page, 'turn')
  await drag(page, again, { x: centre.x + 1 - again.x, y: centre.y + 100 - again.y })
  expect((await spot(page, 'desktop', 'puppets-boats')).turn).toBe(0)
})

test('the Pin moves by itself, in both views', async ({ page }) => {
  await openDesk(page, '/edit?board=puppets')
  await click(page, 'desktop', 1150, 400)
  const before = await spot(page, 'desktop', 'puppets-boats')
  const pin = await at(page, 'desktop', 1150, 323.5)
  await drag(page, pin, { x: 85 * pin.unit, y: 0 }) // a quarter of its width
  await expect(page.locator(picked)).toHaveAttribute('data-part', 'pin')
  expect(await spot(page, 'desktop', 'puppets-boats')).toEqual(before)
  for (const view of ['desktop', 'phone'] as const) {
    const pinX = await stage(page, view)
      .locator('[data-piece="puppets-boats"] button')
      .evaluate((button) => Number(button.style.getPropertyValue('--pin-x')))
    expect(pinX).toBeCloseTo(0.75, 1)
  }

  await page.getByRole('button', { name: 'Pin', exact: true }).click()
  await page.getByRole('button', { name: 'Pin 2' }).click()
  await expect(stage(page, 'phone').locator('[data-piece="puppets-boats"] button img')).toHaveAttribute('src', /star/)
})

test('Escape gives up a drag', async ({ page }) => {
  const server = await openDesk(page)
  const before = await spot(page, 'desktop', 'home-moth')
  await drag(page, await at(page, 'desktop', 400, 380), { x: 60, y: 60 }, false)
  expect(await spot(page, 'desktop', 'home-moth')).not.toEqual(before)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  expect(await spot(page, 'desktop', 'home-moth')).toEqual(before)
  await expect(page.locator(picked)).toHaveCount(1)
  expect(server.saves).toBe(0)
})

test('the handles are over every picture', async ({ page }) => {
  await openDesk(page)
  await click(page, 'desktop', 420, 400)
  // The moon covers this corner of the moths.
  const { x, y } = await handle(page, 'bottom right')
  const top = await page.evaluate(
    ([x, y]) => {
      // What is inert is passed over, so it would not count as being on top.
      for (const board of document.querySelectorAll<HTMLElement>('[data-board]')) board.inert = false
      return document.elementFromPoint(x!, y!)?.getAttribute('data-handle')
    },
    [x, y],
  )
  expect(top).toBe('bottom right')
})

test('a second press on the same spot reaches what is underneath', async ({ page }) => {
  await openDesk(page)
  // Where the moon covers the moths.
  await click(page, 'desktop', 520, 450)
  await expect(page.locator(picked)).toHaveAttribute('data-picked', 'home-moon')
  await click(page, 'desktop', 520, 450)
  await expect(page.locator(picked)).toHaveAttribute('data-picked', 'home-moth')
  await page.getByRole('button', { name: 'A paper moon', exact: true }).click()
  await expect(page.locator(picked)).toHaveAttribute('data-picked', 'home-moon')
})

test('a press on a see-through part of a picture reaches what shows through', async ({ page }) => {
  await openDesk(page)
  // Inside the moon's square, and outside its circle.
  await click(page, 'desktop', 474, 372)
  await expect(page.locator(picked)).toHaveAttribute('data-picked', 'home-moth')
})

test('a piece goes behind another, and in front again', async ({ page }) => {
  await openDesk(page)
  const stack = async (id: string) => (await spot(page, 'desktop', id)).stack
  await click(page, 'desktop', 600, 520)
  expect(await stack('home-moon')).toBeGreaterThan(await stack('home-moth'))
  await page.keyboard.press('[')
  expect(await stack('home-moon')).toBeLessThan(await stack('home-moth'))
  await page.getByRole('button', { name: 'In front' }).click()
  await page.getByRole('button', { name: 'To the front' }).click()
  expect(await stack('home-moon')).toBeGreaterThan(await stack('home-moth'))
  await expect(page.getByRole('button', { name: 'Forward' })).toBeDisabled()
})

test('the keys nudge and remove, and undo brings back', async ({ page }) => {
  await openDesk(page)
  await click(page, 'desktop', 420, 400)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowDown')
  expect(await spot(page, 'desktop', 'home-moth')).toMatchObject({ x: 421, y: 410 })
  await page.keyboard.press('Delete')
  await expect(page.locator('[data-piece="home-moth"]')).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(page.locator('[data-piece="home-moth"]')).toHaveCount(2)
})

test('what a piece opens and its description are kept', async ({ page }) => {
  await openDesk(page)
  await click(page, 'desktop', 420, 400)
  await page.getByRole('button', { name: 'Opens' }).click()
  await page.getByRole('combobox').selectOption({ label: 'Paper Boats' })
  await page.getByRole('button', { name: 'Describe' }).click()
  await page.getByRole('textbox').fill('Moths made of paper')
  // Straight to another piece, without leaving the field first.
  await click(page, 'desktop', 420, 640)
  await click(page, 'desktop', 420, 400)
  await expect(page.getByRole('toolbar', { name: 'Moths made of paper' })).toBeVisible()
  await page.getByRole('button', { name: 'Opens' }).click()
  await expect(page.getByRole('combobox')).toHaveValue('project p-boats')
})

test('Escape leaves the description, keeping what was typed, and then the piece', async ({ page }) => {
  await openDesk(page)
  await click(page, 'desktop', 420, 400)
  await page.getByRole('button', { name: 'Describe' }).click()
  await page.getByRole('textbox').fill('Moths made of paper')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await expect(page.getByRole('toolbar', { name: 'Moths made of paper' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator(picked)).toHaveCount(0)
})

test('a piece that is Waiting on the phone says so, until it is moved there', async ({ page }) => {
  await openDesk(page, '/edit?board=puppets')
  const waiting = stage(page, 'phone').getByRole('button', { name: 'Paper boats: not placed yet' })
  const desktop = await spot(page, 'desktop', 'puppets-boats')
  await waiting.click()
  await expect(stage(page, 'phone').locator(picked)).toHaveAttribute('data-picked', 'puppets-boats')
  await expect(stage(page, 'desktop').locator('[data-twin="puppets-boats"]')).toBeVisible()
  await page.locator(picked).evaluate((element) => element.scrollIntoView({ block: 'center' }))
  await drag(page, await at(page, 'phone', 195, 900), { x: 0, y: -30 })
  await expect(waiting).toHaveCount(0)
  expect((await spot(page, 'phone', 'puppets-boats')).y).toBeLessThan(880)
  expect(await spot(page, 'desktop', 'puppets-boats')).toEqual(desktop)
})

test('the side panes open and close, and are remembered', async ({ page }) => {
  await openDesk(page, '/edit?board=puppets')
  const [menu, phone] = [page.getByRole('button', { name: 'Menu' }), page.getByRole('button', { name: 'Phone' })]
  await expect(menu).toHaveAttribute('aria-pressed', 'true')
  await menu.click()
  await phone.click()
  await expect(stage(page, 'phone')).toHaveCount(0)
  await expect(phone).toHaveAttribute('title', /isn’t placed yet/)
  await page.reload()
  await expect(stage(page, 'desktop')).toBeVisible()
  await expect(phone).toHaveAttribute('aria-pressed', 'false')

  // Without the menu, the lettering opens the same list.
  await page.getByRole('button', { name: 'Boards' }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Home' }).click()
  await expect(page).toHaveURL(/board=home/)
  await expect(page.locator('[data-piece="home-moth"]')).toHaveCount(1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a narrow window shows one side pane at a time', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 })
  await openDesk(page)
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'Phone' }).click()
  await expect(stage(page, 'phone')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-pressed', 'false')
})

test('pinching on a trackpad zooms one view, round the pointer', async ({ page }) => {
  await openDesk(page)
  const before = await at(page, 'desktop', 420, 400)
  const phone = await at(page, 'phone', 0, 0)
  // A trackpad's pinch arrives as a wheel with Ctrl held.
  await stage(page, 'desktop').locator('[data-board]').evaluate(
    (board, { x: clientX, y: clientY }) =>
      board.dispatchEvent(new WheelEvent('wheel', { deltaY: -60, ctrlKey: true, clientX, clientY, bubbles: true, cancelable: true })),
    before,
  )
  await expect.poll(async () => (await at(page, 'desktop', 420, 400)).unit).toBeGreaterThan(before.unit * 1.5)
  const after = await at(page, 'desktop', 420, 400)
  expect(Math.abs(after.x - before.x)).toBeLessThan(3)
  expect(Math.abs(after.y - before.y)).toBeLessThan(3)
  expect(await at(page, 'phone', 0, 0)).toEqual(phone)
})

test('a press on the logo says who changes it', async ({ page }) => {
  await openDesk(page)
  await click(page, 'desktop', 750, 90)
  await expect(page.getByText('Ask your developer to change them.')).toBeVisible()
})

test('a save that does not arrive says so, and is tried again', async ({ page }) => {
  const server = await openDesk(page)
  server.fails = true
  await click(page, 'desktop', 420, 400)
  await page.keyboard.press('ArrowRight')
  await expect(page.getByLabel('Saving')).toHaveText('Not saved yet. Trying again…')
  server.fails = false
  await expect(page.getByLabel('Saving')).toHaveText('Saved to your Draft')
  expect(server.saves).toBe(1)
  expect(await spot(page, 'desktop', 'home-moth')).toMatchObject({ x: 421 })
})
