import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { openDesk } from './desk.ts'

// Projects and their Galleries. The server is played by e2e/desk.ts.

const moon = { name: 'Moon.png', mimeType: 'image/png', buffer: readFileSync('test-site/media/home/cut-out-moon.png') }
const film = { name: 'Moths.mp4', mimeType: 'video/mp4', buffer: readFileSync('test-site/media/puppets/moth-parade.mp4') }
const isSmall = (page: Page) => page.viewportSize()!.width < 700

const title = (page: Page) => page.getByRole('main').getByRole('heading', { level: 1 })
const needs = (page: Page) => page.getByRole('region', { name: 'Still needs' }).getByRole('listitem')
const gallery = (page: Page) => page.getByRole('region', { name: 'Gallery' })
/** What each thing in the Gallery is described as, in the order seen. */
const seen = (page: Page) =>
  gallery(page).locator('[data-id]').evaluateAll((cells) =>
    cells
      .sort((a, b) => Number(getComputedStyle(a).order) - Number(getComputedStyle(b).order))
      .map((cell) => cell.querySelector('textarea')!.value),
  )
const addTo = (page: Page, files: (typeof moon)[]) => gallery(page).getByLabel('Add pictures or MP4 video').setInputFiles(files)
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' }).click()

test('every Project is listed, with how it differs from the site', async ({ page }) => {
  await openDesk(page, '/edit?page=projects', { live: true })
  const puppets = page.getByRole('region', { name: 'Shadow puppets' })
  await expect(puppets.getByRole('listitem')).toHaveText(['Glass HarborUnfinished', 'Moth Parade', "Night's Garden", 'Paper Boats'])
  await puppets.getByRole('link', { name: 'Paper Boats' }).click()
  await expect(title(page)).toHaveText('Paper Boats')
  await expect(page).toHaveURL(/project=p-boats/)
  await page.getByRole('main').getByRole('link', { name: 'Projects' }).click()
  await expect(title(page)).toHaveText('Projects')
})

test('a Project is started by its name, and finished piece by piece', async ({ page }) => {
  await openDesk(page, '/edit?page=projects')
  await page.getByRole('button', { name: 'New Project' }).click()
  const sheet = page.getByRole('dialog', { name: 'New Project' })
  await expect(sheet.getByLabel('Name')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(sheet.getByRole('alert')).toHaveText('Give it a name first.')
  await page.keyboard.type('paper boats')
  await page.keyboard.press('Enter')
  await expect(sheet.getByRole('alert')).toHaveText('There is already a Project called Paper Boats in Shadow puppets.')
  await sheet.getByLabel('Name').fill('Tin Birds')
  await page.keyboard.press('Enter')

  await expect(title(page)).toHaveText('Tin Birds')
  await expect(sheet).toHaveCount(0)
  await expect(needs(page)).toHaveText(['a title picture', 'a Description picture', 'the words of its Description', 'something in its Gallery'])
  await page.getByLabel('Choose a picture').first().setInputFiles(moon)
  await expect(needs(page)).toHaveCount(3)
  await page.getByLabel('Choose a picture').setInputFiles(moon)
  await expect(needs(page)).toHaveCount(2)
  await page.getByLabel('The same words, typed out').fill('Birds, cut from tins.')
  await expect(needs(page)).toHaveText(['something in its Gallery'])
  await addTo(page, [moon])
  await expect(page.getByText('Finished.')).toBeVisible()

  // Its first picture goes on its Board, and is picked there.
  await page.getByRole('button', { name: 'Pin its first picture there' }).click()
  await expect(page).toHaveURL(/board=puppets/)
  const tools = page.getByRole('toolbar')
  await tools.getByRole('button', { name: 'Opens' }).click()
  await expect(page.getByLabel('When someone clicks it, it opens').locator('option:checked')).toHaveText('Tin Birds')
  await expect(page.locator('[data-picked]')).toBeInViewport()
})

test('undo of a new Project takes it away, and redo shows it again', async ({ page }) => {
  await openDesk(page, '/edit?page=projects')
  await page.getByRole('button', { name: 'New Project' }).click()
  await page.keyboard.type('Tin Birds')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Tin Birds')
  await undo(page)
  await expect(title(page)).toHaveText('Projects')
  await expect(page.getByRole('link', { name: 'Tin Birds' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(title(page)).toHaveText('Tin Birds')
})

test('a Project is renamed as she types, and never left without a name', async ({ page }) => {
  const server = await openDesk(page, '/edit?project=p-boats', { live: true })
  const name = page.getByRole('main').getByLabel('Name')
  await name.fill('Tin Boats ')
  await expect(title(page)).toHaveText('Tin Boats')
  await name.fill('')
  await name.blur()
  await expect(name).toHaveValue('Tin Boats')
  await expect(page.getByLabel('Saving')).toHaveText(/^Saved/)
  expect(server.saves).toBeGreaterThan(0)
  await undo(page)
  await expect(title(page)).toHaveText('Paper Boats')
})

test('undo changes the words in a box that still has the cursor', async ({ page }) => {
  await openDesk(page, '/edit?project=p-boats')
  const name = page.getByRole('main').getByLabel('Name')
  await name.fill('Tin Boats')
  await expect(title(page)).toHaveText('Tin Boats')
  // As an iPhone presses a button: the cursor stays in the box.
  await page.getByRole('button', { name: 'Undo' }).dispatchEvent('click')
  await expect(name).toBeFocused()
  await expect(name).toHaveValue('Paper Boats')
})

test('several go into a Gallery at once, and only what can’t is refused', async ({ page }) => {
  await openDesk(page, '/edit?project=p-boats')
  await addTo(page, [moon, { ...film, name: 'clip.mov', mimeType: 'video/quicktime' }, moon])
  await expect(gallery(page).getByRole('alert')).toHaveText(/^clip\.mov: The Gallery takes video as MP4 only/)
  expect(await seen(page)).toEqual(['Paper boats', '', ''])
  await undo(page)
  expect(await seen(page)).toEqual(['Paper boats', ''])
})

test('a video goes up in parts, and shows as one', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'this WebKit plays no MP4')
  const server = await openDesk(page, '/edit?project=p-boats')
  await addTo(page, [film])
  await expect(gallery(page).getByText('Video', { exact: true })).toBeVisible()
  expect(server.uploads.map(({ pathname }) => pathname.replace(/.*files\/[^/]+/, ''))).toEqual(['', '/1', '/done'])
  expect(Object.fromEntries(server.uploads[0]!.searchParams)).toEqual({ name: 'Moths.mp4', width: '64', height: '36' })
})

test('what did not arrive can be sent again, and the rest after it', async ({ page }) => {
  const server = await openDesk(page, '/edit?project=p-boats')
  server.fails = true
  await addTo(page, [moon, moon])
  await expect(gallery(page).getByRole('alert')).toContainText('Not all of them arrived.')
  server.fails = false
  await gallery(page).getByRole('button', { name: 'Try again' }).click()
  await expect.poll(() => seen(page)).toEqual(['Paper boats', '', ''])
  await expect(gallery(page).getByRole('alert')).toHaveCount(0)
})

test('files keep coming while she is elsewhere, and the bar says so', async ({ page }) => {
  await openDesk(page, '/edit?project=p-boats')
  let go = () => {}
  const wait = new Promise<void>((resolve) => (go = resolve))
  await page.route('**/edit/files/**', async (route) => {
    await wait
    await route.fallback()
  })
  await addTo(page, [moon])
  await expect(gallery(page).getByText(/^Adding…/)).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: 'Projects' }).click()
  await expect(page.getByLabel('Saving')).toHaveText('Adding files…')
  go()
  await expect(page.getByLabel('Saving')).toHaveText(/^Saved/)
  await page.getByRole('link', { name: 'Paper Boats' }).click()
  expect(await seen(page)).toEqual(['Paper boats', ''])
})

test('the Gallery is put in order by its grips, dragged or by the keys', async ({ page }) => {
  await openDesk(page, '/edit?project=p-garden')
  const now = ['A garden at night', 'A garden wall', 'A garden gate']
  expect(await seen(page)).toEqual(now)
  const middle = async (name: string) => {
    const box = (await gallery(page).getByRole('button', { name, exact: true }).boundingBox())!
    return [box.x + box.width / 2, box.y + box.height / 2] as const
  }
  await gallery(page).getByRole('button', { name: 'Move A garden gate', exact: true }).scrollIntoViewIfNeeded()
  await page.mouse.move(...(await middle('Move A garden gate')))
  await page.mouse.down()
  await page.mouse.move(...(await middle('Move A garden wall')), { steps: 6 })
  // It takes its new place as it goes.
  expect(await seen(page)).toEqual(['A garden at night', 'A garden gate', 'A garden wall'])
  await page.mouse.up()
  expect(await seen(page)).toEqual(['A garden at night', 'A garden gate', 'A garden wall'])
  await undo(page)
  expect(await seen(page)).toEqual(now)

  const grip = gallery(page).getByRole('button', { name: 'Move A garden at night', exact: true })
  await grip.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  expect(await seen(page)).toEqual(['A garden wall', 'A garden gate', 'A garden at night'])
  await expect(grip).toBeFocused()
})

test('a quick flick counts, though nothing was drawn between the move and the release', async ({ page }) => {
  await openDesk(page, '/edit?project=p-garden')
  const [gate, night] = ['Move A garden gate', 'Move A garden at night'].map((name) => gallery(page).getByRole('button', { name, exact: true }))
  await gate!.scrollIntoViewIfNeeded()
  const goal = (await night!.boundingBox())!
  await gate!.evaluate(async (grip, { x, y }) => {
    const press = (type: string, at: { clientX: number; clientY: number }) =>
      grip.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, isPrimary: true, ...at }))
    const own = grip.getBoundingClientRect()
    press('pointerdown', { clientX: own.x + 5, clientY: own.y + 5 })
    await new Promise((resolve) => setTimeout(resolve, 50))
    press('pointermove', { clientX: x + 60, clientY: y + 60 })
    press('pointerup', { clientX: x + 60, clientY: y + 60 })
  }, goal)
  expect(await seen(page)).toEqual(['A garden gate', 'A garden at night', 'A garden wall'])
})

test('a picture is removed and described, but a live Project keeps its last', async ({ page }) => {
  await openDesk(page, '/edit?project=p-moth', { live: true })
  await gallery(page).getByRole('button', { name: 'Remove Moths crossing a lamp' }).click()
  expect(await seen(page)).toEqual(['Paper moths'])
  await expect(gallery(page).getByRole('button', { name: /^Remove/ })).toHaveCount(0)
  await gallery(page).getByLabel('Describe it').fill('Moths of paper')
  await expect(gallery(page).getByRole('button', { name: 'Move Moths of paper', exact: true })).toBeVisible()
  await undo(page)
  await undo(page)
  expect(await seen(page)).toEqual(['Moths crossing a lamp', 'Paper moths'])
})

test('removing a Project says what goes with it, and undo brings it back', async ({ page }) => {
  await openDesk(page, '/edit?project=p-moth')
  await page.getByRole('button', { name: 'Remove this Project' }).click()
  const main = page.getByRole('main')
  await expect(main.getByText('Remove Moth Parade?')).toBeVisible()
  await expect(main.getByRole('listitem').filter({ hasText: ', on ' })).toHaveText([
    'Paper moths, on Home', 'Paper moths, on Shadow puppets', 'Moth Parade, on Shadow puppets',
  ])
  await main.getByRole('button', { name: 'Remove it' }).click()
  await expect(title(page)).toHaveText('Projects')
  await expect(main.getByRole('link', { name: 'Moth Parade' })).toHaveCount(0)
  await undo(page)
  await expect(title(page)).toHaveText('Moth Parade')
})

test('the Projects are a press away from a Board, and a Board from them', async ({ page }) => {
  await openDesk(page, '/edit?board=puppets')
  await page.getByRole('link', { name: isSmall(page) ? 'Projects' : 'Projects and Galleries' }).click()
  await expect(title(page)).toHaveText('Projects')
  await page.getByRole('button', { name: 'Boards' }).first().click()
  await page.getByRole('dialog', { name: 'Boards' }).getByRole('link', { name: 'Home' }).click()
  await expect(page.locator('[data-board]').first()).toBeVisible()
})
