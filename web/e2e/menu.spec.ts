import { expect, test, type Page } from '@playwright/test'
import { expectBox } from './board.ts'
import { signedIn } from './pass.ts'
import { explore, heading, menu, open, sameVisit, windowSize } from './visit.ts'

const link = (page: Page, name: string) => menu(page).getByRole('link', { name, exact: true })
const fold = (page: Page) => menu(page).getByRole('button', { name: 'Projects in Shadow puppets' })
const edge = (page: Page) => page.locator('[data-menu-edge]')
const PROJECTS = ['Moth Parade', "Night's Garden", 'Paper Boats']

/** Every kind of public page, and one that is not there. */
const PAGES = ['/', '/about', '/puppets', '/puppets/paper-boats', '/nothing-here']

test('the explore sign slides in the menu, a torn sheet from the top of the window to the bottom', async ({ page }) => {
  await open(page, '/')
  await expect(menu(page)).toBeHidden()
  await explore(page).click()

  const { width, height } = await windowSize(page)
  await expectBox(menu(page), [-10, 0, Math.min(390, width * 0.92), height])
  await expect(menu(page)).toHaveCSS('transition-duration', /^0\.3s/)
  // The logo, then the Categories in their order, then About.
  await expect(menu(page).getByRole('link')).toHaveCount(3)
  await expect(menu(page).getByRole('link').nth(0)).toHaveAccessibleName('Liz Wood')
  await expect(menu(page).getByRole('link').nth(1)).toHaveAccessibleName('Shadow puppets')
  await expect(menu(page).getByRole('link').nth(2)).toHaveAccessibleName('About')
})

for (const path of PAGES) {
  test(`the sheet's edge peeks in on ${path}, and pressing it opens the menu`, async ({ page }) => {
    await open(page, path)
    const { height } = await windowSize(page)
    const box = (await edge(page).boundingBox())!
    expect(Math.round(box.x + box.width)).toBe(15)
    expect(Math.round(box.height)).toBe(height)
    await expect(explore(page)).toBeVisible()

    await page.mouse.click(7, height / 2)
    await expect(menu(page)).toBeVisible()
  })
}

test('the Editor has no menu', async ({ page }) => {
  await page.setExtraHTTPHeaders(await signedIn())
  await page.goto('/edit')
  await expect(page.getByLabel('Saving')).toBeVisible()
  await expect(edge(page)).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: 'Menu', includeHidden: true })).toHaveCount(0)
  // The desk draws the explore sign as part of the Board, but it can't be pressed.
  await expect(page.locator('[data-board]:not([inert])')).toHaveCount(0)
})

test('the Category you are in is open already, and the page you are on is ringed', async ({ page }) => {
  await open(page, '/puppets/paper-boats')
  await explore(page).click()
  await expect(fold(page)).toHaveAttribute('aria-expanded', 'true')
  for (const name of PROJECTS) await expect(link(page, name)).toBeVisible()
  await expect(link(page, 'Paper Boats')).toHaveAttribute('aria-current', 'page')
  await expect(link(page, 'Paper Boats')).toHaveCSS('border-top-color', 'rgb(17, 17, 17)')
  for (const name of ['Moth Parade', 'Shadow puppets', 'About']) {
    await expect(link(page, name)).not.toHaveAttribute('aria-current')
    await expect(link(page, name)).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)')
  }
})

for (const [path, current, open_] of [
  ['/', undefined, false],
  ['/about', 'About', false],
  ['/puppets', 'Shadow puppets', true],
  ["/puppets/night's-garden", "Night's Garden", true],
  ['/puppets/night%27s-garden', "Night's Garden", true],
] as const) {
  test(`on ${path} the ring is round ${current ?? 'nothing'}`, async ({ page }) => {
    await open(page, path)
    await explore(page).click()
    await expect(fold(page)).toHaveAttribute('aria-expanded', String(open_))
    await expect(link(page, 'Moth Parade')).toBeVisible({ visible: open_ })
    const ringed = menu(page).locator('nav a[aria-current="page"]:not([aria-label="Home"])').filter({ visible: true })
    const names = await ringed.evaluateAll((links) => links.map((a) => a.querySelector('img')!.alt))
    expect(names.filter((name) => name !== 'Liz Wood')).toEqual(current ? [current] : [])
  })
}

test('a fold arrow opens and closes a Category, and says which it did', async ({ page }) => {
  await open(page, '/')
  await explore(page).click()
  await expect(link(page, 'Moth Parade')).toBeHidden()

  await fold(page).click()
  await expect(fold(page)).toHaveAttribute('aria-expanded', 'true')
  for (const name of PROJECTS) await expect(link(page, name)).toBeVisible()
  await expect(menu(page)).toBeVisible()
  await expect(page).toHaveURL('/')

  await fold(page).click()
  await expect(fold(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(link(page, 'Moth Parade')).toBeHidden()
})

test('choosing from the menu closes it and shows that page without reloading', async ({ page }) => {
  await open(page, '/about')
  for (const [name, path, title] of [
    ['Shadow puppets', '/puppets', 'Shadow puppets'],
    ["Night's Garden", "/puppets/night's-garden", "Night's Garden"],
    ['Paper Boats', '/puppets/paper-boats', 'Paper Boats'],
    ['About', '/about', 'About'],
    ['Liz Wood', '/', 'Liz Wood'],
  ] as const) {
    await explore(page).click()
    await link(page, name).click()
    await expect(page).toHaveURL(path)
    await expect(heading(page)).toHaveText(title)
    await expect(menu(page)).toBeHidden()
  }
  expect(await sameVisit(page)).toBe(true)
})

test('choosing the page you are on only closes the menu', async ({ page }) => {
  await open(page, '/puppets/paper-boats')
  await explore(page).click()
  await link(page, 'Paper Boats').click()
  await expect(menu(page)).toBeHidden()
  await expect(page).toHaveURL('/puppets/paper-boats')
})

test('the menu opened again while the chosen Board is on its way stays open and still works', async ({ page }) => {
  await open(page, '/about')
  // Hold back the next Board's script, as a slow connection does.
  let arrive = () => {}
  const held = new Promise<void>((done) => (arrive = done))
  await page.route('**/*.js', async (route) => {
    await held
    await route.continue()
  })
  await explore(page).click()
  await link(page, 'Shadow puppets').click()
  await expect(page).toHaveURL('/puppets')
  await expect(heading(page)).toHaveText('About') // still the old Board
  await explore(page).click()

  arrive()
  await expect(heading(page)).toHaveText('Shadow puppets')
  await expect(menu(page)).toBeVisible()
  await link(page, 'About').click()
  await expect(heading(page)).toHaveText('About')
  await expect(menu(page)).toBeHidden()
})

test('the close button closes the menu', async ({ page }) => {
  await open(page, '/puppets/paper-boats')
  await explore(page).click()
  await menu(page).getByRole('button', { name: 'Close' }).click()
  await expect(menu(page)).toBeHidden()
})

test('a press outside the menu closes it, and does nothing else', async ({ page }) => {
  await open(page, '/')
  await explore(page).click()
  await expect(menu(page)).toBeVisible()
  const { width } = await windowSize(page)
  await page.mouse.click(width - 10, 40) // on the contact sign
  await expect(menu(page)).toBeHidden()
  await expect(page).toHaveURL('/')
})

test('a link in the menu grows and fades under the pointer', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Pointers')
  await open(page, '/')
  await explore(page).click()
  await link(page, 'About').hover()
  await expect(link(page, 'About')).toHaveCSS('transform', 'matrix(1.1, 0, 0, 1.1, 0, 0)')
  await expect(link(page, 'About').getByRole('img')).toHaveCSS('opacity', '0.8')
})

test('the menu is worked from the keyboard: it takes the focus, and Escape gives it back', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Keyboards')
  await open(page, '/puppets')
  await explore(page).press('Enter')
  await expect(menu(page).getByRole('button', { name: 'Close' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu(page)).toBeHidden()
  await expect(explore(page)).toBeFocused()
})

test('About is in sight however long the list above it is, and the list shows there is more', async ({ page }) => {
  const { width } = await windowSize(page)
  await page.setViewportSize({ width, height: 300 })
  await open(page, '/puppets/moth-parade')
  await explore(page).click()

  const list = menu(page).locator('[data-scroller]')
  const lastProject = link(page, 'Paper Boats')
  await expect(link(page, 'About')).toBeInViewport({ ratio: 0.99 }) // to within a fraction of a pixel
  await expect(lastProject).not.toBeInViewport({ ratio: 1 })
  await expect(list).toHaveAttribute('data-more-below')
  await expect(list).not.toHaveAttribute('data-more-above')

  await list.evaluate((element) => element.scrollTo(0, element.scrollHeight))
  await expect(lastProject).toBeInViewport({ ratio: 1 })
  await expect(list).not.toHaveAttribute('data-more-below')
  await expect(list).toHaveAttribute('data-more-above')
  await expect(link(page, 'About')).toBeInViewport({ ratio: 0.99 }) // to within a fraction of a pixel
})

test('About follows straight after the Categories when everything fits', async ({ page }) => {
  const { width } = await windowSize(page)
  await page.setViewportSize({ width, height: 900 })
  await open(page, '/about')
  await explore(page).click()
  const above = (await link(page, 'Shadow puppets').boundingBox())!
  const about = (await link(page, 'About').boundingBox())!
  expect(about.y - (above.y + above.height)).toBeLessThan(30)
  await expect(menu(page).locator('[data-scroller]')).not.toHaveAttribute('data-more-below')
})

test('the Projects\u2019 lettering is fetched only once the menu is opened', async ({ page }) => {
  const fetched: string[] = []
  page.on('request', (request) => fetched.push(decodeURIComponent(request.url())))
  const lettering = () => fetched.filter((url) => url.includes("label-night's-garden"))

  await open(page, '/')
  expect(lettering()).toEqual([])
  await explore(page).click()
  await expect.poll(lettering).toHaveLength(1)
})

test('opening the menu moves nothing on the page behind it', async ({ page }) => {
  await open(page, '/puppets/paper-boats')
  const logo = page.getByRole('main').getByRole('link', { name: 'Liz Wood' })
  const before = await logo.boundingBox()
  await explore(page).click()
  await expect(menu(page)).toBeVisible()
  expect(await logo.boundingBox()).toEqual(before)
})

test('nothing slides or unfolds for someone who asked for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, '/puppets')
  await expect(edge(page)).toHaveCSS('transition-duration', '0s')
  await explore(page).click()
  await expect(menu(page)).toHaveCSS('transition-duration', '0s')
  await expect(menu(page).locator('[data-projects]')).toHaveCSS('transition-duration', '0s')
})
