// What a visitor with a mouse does on a Board.
import { expect, test, type Page } from '@playwright/test'
import { boxOf, expectBox, piece, pieceAt, type Box } from './board.ts'

test.skip(({ isMobile }) => isMobile, 'Worked by mouse')

// Home at 1500 by 860, where a Board unit is a pixel.
const MOTH: Box = [263.39, 289.78, 313.22, 220.44]
const MOTH_PIN: Box = [392.38, 288.87, 42.69, 42.69]
/** A point of the moths that nothing covers. */
const ON_MOTH = { x: 300, y: 340 }

const moved = ([x, y, width, height]: Box, dx: number, dy: number): Box => [x + dx, y + dy, width, height]

async function drag(page: Page, from: { x: number; y: number }, by: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 4 })
  await page.mouse.up()
}

/** Marks this visit, so that a reload of the site can be told from a change of page. */
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => Object.assign(window, { sameVisit: true }))
}
const sameVisit = (page: Page) => page.evaluate(() => 'sameVisit' in window)

test.describe('links', () => {
  test('a press on an Item opens its Project in place, without the site reloading', async ({ page }) => {
    await open(page, '/puppets')
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect(page).toHaveURL("/puppets/night's-garden")
    await expect(page.getByRole('heading', { level: 1 })).toHaveText("Night's Garden")
    expect(await sameVisit(page)).toBe(true)
  })

  test('a Label opens what it names', async ({ page }) => {
    await open(page, '/')
    await page.getByRole('link', { name: 'Shadow puppets' }).click()
    await expect(page).toHaveURL('/puppets')
    expect(await sameVisit(page)).toBe(true)
  })

  test('an Item can be opened in a new tab, as any link can', async ({ page, context }) => {
    await open(page, '/')
    const tab = context.waitForEvent('page')
    await page.getByRole('link', { name: 'Paper moths' }).click({ modifiers: ['ControlOrMeta'] })
    await expect(await tab).toHaveURL('/puppets/moth-parade')
    await expect(page).toHaveURL('/')
  })

  test('an Item and a Label can be opened from the keyboard', async ({ page }) => {
    await open(page, '/')
    await page.getByRole('link', { name: 'Shadow puppets' }).press('Enter')
    await expect(page).toHaveURL('/puppets')
    await page.getByRole('link', { name: 'Paper boats' }).press('Enter')
    await expect(page).toHaveURL('/puppets/paper-boats')
  })

  test('an Item with an outside address opens it in a new tab', async ({ page, context }) => {
    await context.route('https://example.com/**', (route) => route.fulfill({ contentType: 'text/html', body: 'there' }))
    await open(page, '/about')
    const link = page.getByRole('link', { name: 'The artist' })
    await expect(link).toHaveAttribute('rel', 'noopener')
    const tab = context.waitForEvent('page')
    await link.click()
    await expect(await tab).toHaveURL('https://example.com/')
    await expect(page).toHaveURL('/about')
  })

  test('an Item or Fixture without a link is not a link, and pressing it does nothing', async ({ page }) => {
    await open(page, '/')
    await expect(page.getByRole('link', { name: 'A paper moon' })).toHaveCount(0)
    await page.getByRole('img', { name: 'A paper moon' }).click()
    await expect(page).toHaveURL('/')

    await open(page, '/about')
    const words = page.getByRole('img', { name: 'Words about the artist' })
    await expect(page.getByRole('link', { name: 'Words about the artist' })).toHaveCount(0)
    await expect(words).not.toHaveCSS('cursor', /pointer/)
  })
})

test.describe('dragging', () => {
  // Wider than tall at three sizes, and a window taller than wide, which shows
  // the phone Arrangement. `at` is on the moths, away from anything else.
  for (const { name, width, height, at } of [
    { name: '1500 by 860', width: 1500, height: 860, at: ON_MOTH },
    { name: '1280 by 720', width: 1280, height: 720, at: { x: 263, y: 285 } },
    { name: '1920 by 1080', width: 1920, height: 1080, at: { x: 395, y: 427 } },
    { name: 'an upright window', width: 600, height: 900, at: { x: 80, y: 350 } },
  ]) {
    test(`an Item and its Pin stay under the pointer, still tilted, on ${name}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await open(page, '/')
      const item = await boxOf(piece(page, 'home-moth'))
      const pin = await boxOf(page.getByRole('button', { name: 'Unpin Paper moths' }))

      await drag(page, at, { x: 150, y: 90 })

      await expectBox(piece(page, 'home-moth'), moved(item, 150, 90))
      await expectBox(page.getByRole('button', { name: 'Unpin Paper moths' }), moved(pin, 150, 90))
      await expect(page).toHaveURL('/') // a drag never opens the link
    })
  }

  test('a drag goes on outside the Item and the window, until the button is let go', async ({ page }) => {
    await open(page, '/')
    await page.mouse.move(ON_MOTH.x, ON_MOTH.y)
    await page.mouse.down()
    await page.mouse.move(ON_MOTH.x + 20, ON_MOTH.y)
    await page.mouse.move(900, -60) // far off the Item, and above the window
    await expectBox(piece(page, 'home-moth'), [863.39, -110.22, 313.22, 220.44]) // its centre stops at the edge
    await page.mouse.up()

    await page.mouse.move(400, 400, { steps: 2 })
    await expectBox(piece(page, 'home-moth'), [863.39, -110.22, 313.22, 220.44])
    await expect(page).toHaveURL('/')
  })

  test('5 pixels is a press, which opens the link and moves nothing', async ({ page }) => {
    await open(page, '/')
    await page.mouse.move(ON_MOTH.x, ON_MOTH.y)
    await page.mouse.down()
    await page.mouse.move(ON_MOTH.x + 5, ON_MOTH.y)
    await expectBox(piece(page, 'home-moth'), MOTH)
    await page.mouse.up()
    await expect(page).toHaveURL('/puppets/moth-parade')
  })

  test('more than 5 pixels is a drag, which does not open the link', async ({ page }) => {
    await open(page, '/')
    await drag(page, ON_MOTH, { x: 6, y: 0 })
    await expectBox(piece(page, 'home-moth'), moved(MOTH, 6, 0))
    await expectBox(page.getByRole('button', { name: 'Unpin Paper moths' }), moved(MOTH_PIN, 6, 0))
    await expect(page).toHaveURL('/')

    // The next press is a press again.
    await page.getByRole('link', { name: 'Paper moths' }).click()
    await expect(page).toHaveURL('/puppets/moth-parade')
  })

  test('pressing an Item brings it above everything', async ({ page }) => {
    await open(page, '/')
    expect(await pieceAt(page, 500, 440)).toBe('home-moon')
    await page.mouse.move(ON_MOTH.x, ON_MOTH.y)
    await page.mouse.down()
    expect(await pieceAt(page, 500, 440)).toBe('home-moth')

    // The Header too: the logo is at 652 to 848 across, 26 to 164 down.
    await page.mouse.move(ON_MOTH.x + 330, ON_MOTH.y - 260, { steps: 4 })
    await page.mouse.up()
    expect(await pieceAt(page, 700, 100)).toBe('home-moth')
  })

  test('an Item cannot be dragged off the Board and lost', async ({ page }) => {
    await open(page, '/')
    await drag(page, ON_MOTH, { x: -900, y: -900 })
    await expectBox(piece(page, 'home-moth'), [-156.61, -110.22, 313.22, 220.44])

    await drag(page, { x: 100, y: 60 }, { x: 2000, y: 2000 })
    await expectBox(piece(page, 'home-moth'), [1343.39, 749.78, 313.22, 220.44])
  })

  test('a Fixture stays where it is', async ({ page }) => {
    await open(page, '/')
    const label = await boxOf(piece(page, 'home-label'))
    await drag(page, { x: 420, y: 640 }, { x: 200, y: -100 })
    await expectBox(piece(page, 'home-label'), label)
    await expect(page).toHaveURL('/')
  })
})

test.describe('the see-through parts of a picture', () => {
  // Home's moon is a cut-out. Both points are in its box but outside the moon:
  // the moths are behind the one, and nothing is behind the other.
  const OVER_MOTH = { x: 471, y: 389 }
  const OVER_PAPER = { x: 648, y: 586 }

  test('a press goes to what can be seen there', async ({ page }) => {
    await open(page, '/')
    expect(await pieceAt(page, OVER_MOTH.x, OVER_MOTH.y)).toBe('home-moon')
    await page.mouse.click(OVER_MOTH.x, OVER_MOTH.y)
    await expect(page).toHaveURL('/puppets/moth-parade')
    expect(await sameVisit(page)).toBe(true)
  })

  test('and so does one that opens a new tab', async ({ page, context }) => {
    await open(page, '/')
    const tab = context.waitForEvent('page')
    await page.keyboard.down('ControlOrMeta')
    await page.mouse.click(OVER_MOTH.x, OVER_MOTH.y)
    await page.keyboard.up('ControlOrMeta')
    await expect(await tab).toHaveURL('/puppets/moth-parade')
    await expect(page).toHaveURL('/')
  })

  test('a drag moves what can be seen there, and nothing if that is the paper', async ({ page }) => {
    await open(page, '/')
    const moon = await boxOf(piece(page, 'home-moon'))
    await drag(page, OVER_PAPER, { x: 80, y: 40 })
    await drag(page, OVER_MOTH, { x: -60, y: 50 })
    await expectBox(piece(page, 'home-moth'), moved(MOTH, -60, 50))
    await expectBox(piece(page, 'home-moon'), moon)
    await expect(page).toHaveURL('/')
  })
})

test('the whole site has the hand-drawn cursors', async ({ page }) => {
  await open(page, '/')
  await expect(page.locator('body')).toHaveCSS('cursor', /cursor.*auto|data:image.*auto/)
  for (const acts of [
    page.getByRole('link', { name: 'Shadow puppets' }),
    page.getByRole('button', { name: 'Unpin Paper moths' }),
    page.getByRole('button', { name: 'Explore' }),
  ]) {
    await expect(acts).toHaveCSS('cursor', /10 0, pointer/)
  }
  await expect(page.getByRole('link', { name: 'Paper moths' })).toHaveCSS('cursor', /15 15, grab/)
  await expect(page.getByRole('img', { name: 'A paper moon' })).toHaveCSS('cursor', /15 15, grab/)
})
