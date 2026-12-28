import { expect, test } from '@playwright/test'
import { publicPages } from '../src/content/public-pages.ts'
import { galleries, site } from '../test-site/site.ts'

for (const { path, title } of publicPages(site)) {
  test(`${path} opens directly, with its picture, and fits the screen`, async ({ page }) => {
    const problems: string[] = []
    page.on('pageerror', (error) => problems.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))

    await page.goto(path)
    await expect(page).toHaveTitle(new RegExp(title))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
    for (const picture of await page.locator('img').all()) {
      await expect(picture).toHaveJSProperty('complete', true)
      await expect(picture).not.toHaveJSProperty('naturalWidth', 0)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    expect(problems).toEqual([])
  })
}

test('a visitor can go from Home to a Project and back without the page reloading', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => Object.assign(window, { sameVisit: true }))

  await page.getByRole('link', { name: 'Shadow puppets' }).click()
  await page.getByRole('link', { name: "Night's Garden" }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("Night's Garden")
  await expect(page).toHaveURL("/puppets/night's-garden")

  await page.goBack()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shadow puppets')
  expect(await page.evaluate(() => 'sameVisit' in window)).toBe(true)
})

test('an apostrophe in an address may also arrive encoded', async ({ page }) => {
  await page.goto('/puppets/night%27s-garden')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("Night's Garden")
})

for (const address of ['/nothing-here', '/puppets/nothing-here']) {
  test(`${address} says nothing is there and leads back Home`, async ({ page }) => {
    await page.goto(address)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Not found')
    await page.getByRole('link', { name: 'Back to the home Board' }).click()
    await expect(page).toHaveURL('/')
  })
}

test('a video can be fetched in parts, as phones do', async ({ request }) => {
  const video = galleries['moth-parade']!.find((file) => file.endsWith('.mp4'))!
  const part = await request.get(`/media/${video}`, { headers: { range: 'bytes=0-99' } })
  expect(part.status()).toBe(206)
  expect(part.headers()['content-type']).toBe('video/mp4')
  expect((await part.body()).length).toBe(100)
})
