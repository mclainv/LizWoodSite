import { expect, test, type Page } from '@playwright/test'
import { expectBox } from './board.ts'

const explore = (page: Page) => page.getByRole('button', { name: 'Explore' })
const menu = (page: Page) => page.getByRole('dialog', { name: 'Menu' })
/** The address changes before the next Board is drawn, so this is what says it has been. */
const heading = (page: Page) => page.getByRole('heading', { level: 1 })

async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => Object.assign(window, { sameVisit: true }))
}

test('the explore sign slides in the menu, a sheet 300 px wide and 80% of the window tall', async ({ page }) => {
  await open(page, '/')
  await expect(menu(page)).toBeHidden()
  await explore(page).click()

  const height = await page.evaluate(() => window.innerHeight)
  await expectBox(menu(page), [-20, 0, 300, height * 0.8])
  await expect(menu(page)).toHaveCSS('transition-duration', /^0\.3s/)
  await expect(menu(page).getByRole('link')).toHaveCount(2)
  await expect(menu(page).getByRole('link').nth(0)).toHaveAccessibleName('Shadow puppets') // the Categories in their order
  await expect(menu(page).getByRole('link').nth(1)).toHaveAccessibleName('About') // then About
})

test('choosing from the menu closes it and shows that Board without reloading', async ({ page }) => {
  await open(page, '/about')
  for (const [name, path] of [['Shadow puppets', '/puppets'], ['About', '/about']] as const) {
    await explore(page).click()
    await menu(page).getByRole('link', { name }).click()
    await expect(page).toHaveURL(path)
    await expect(heading(page)).toHaveText(name)
    await expect(menu(page)).toBeHidden()
  }
  expect(await page.evaluate(() => 'sameVisit' in window)).toBe(true)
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
  await menu(page).getByRole('link', { name: 'Shadow puppets' }).click()
  await expect(page).toHaveURL('/puppets')
  await expect(heading(page)).toHaveText('About') // still the old Board
  await explore(page).click()

  arrive()
  await expect(heading(page)).toHaveText('Shadow puppets')
  await expect(menu(page)).toBeVisible()
  await menu(page).getByRole('link', { name: 'About' }).click()
  await expect(heading(page)).toHaveText('About')
  await expect(menu(page)).toBeHidden()
})

test('a press outside the menu closes it, and does nothing else', async ({ page }) => {
  await open(page, '/')
  await explore(page).click()
  await expect(menu(page)).toBeVisible()
  const width = await page.evaluate(() => window.innerWidth)
  await page.mouse.click(width - 40, 40) // on the contact sign
  await expect(menu(page)).toBeHidden()
  await expect(page).toHaveURL('/')
})

test('a link in the menu grows and fades under the pointer', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Pointers')
  await open(page, '/')
  await explore(page).click()
  const link = menu(page).getByRole('link', { name: 'About' })
  await link.hover()
  await expect(link).toHaveCSS('transform', 'matrix(1.1, 0, 0, 1.1, 0, 0)')
  await expect(link.getByRole('img')).toHaveCSS('opacity', '0.8')
})

test('Project pages have no menu', async ({ page }) => {
  await page.goto('/puppets/moth-parade')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Moth Parade')
  await expect(explore(page)).toHaveCount(0)
})

test('the menu is worked from the keyboard: it takes the focus, and Escape gives it back', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Keyboards')
  await open(page, '/puppets')
  await explore(page).press('Enter')
  await expect(menu(page).getByRole('link', { name: 'Shadow puppets' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu(page)).toBeHidden()
  await expect(explore(page)).toBeFocused()
})
