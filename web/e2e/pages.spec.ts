import { expect, test, type Page } from '@playwright/test'
import { open, sameVisit } from './visit.ts'

// The test site's public pages. Glass Harbor is missing because it is Unfinished.
const pages = [
  ['/', 'Liz Wood'],
  ['/about', 'About'],
  ['/puppets', 'Shadow puppets'],
  ['/puppets/moth-parade', 'Moth Parade'],
  ["/puppets/night's-garden", "Night's Garden"],
  ['/puppets/paper-boats', 'Paper Boats'],
] as const

for (const [path, title] of pages) {
  test(`${path} opens directly, with its picture, and fits the screen`, async ({ page }) => {
    const problems: string[] = []
    page.on('pageerror', (error) => problems.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))

    await page.goto(path)
    await expect(page).toHaveTitle(new RegExp(title))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
    // Those of the other Arrangement are hidden, and never fetched.
    for (const picture of await page.locator('img:visible').all()) {
      await picture.scrollIntoViewIfNeeded() // one far down waits until it is neared
      await expect(picture).toHaveJSProperty('complete', true)
      await expect(picture).not.toHaveJSProperty('naturalWidth', 0)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    expect(problems).toEqual([])
  })
}

test('a visitor can go from Home to a Project and back without the page reloading', async ({ page }) => {
  await open(page, '/') // a press before React is there would load the next page anew

  await page.getByRole('link', { name: 'Shadow puppets' }).click() // the Label
  await page.getByRole('link', { name: 'A garden at night' }).click() // an Item
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("Night's Garden")
  await expect(page).toHaveURL("/puppets/night's-garden")

  await page.goBack()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shadow puppets')
  expect(await sameVisit(page)).toBe(true)
})

test('an apostrophe in an address may also arrive encoded', async ({ page }) => {
  await page.goto('/puppets/night%27s-garden')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("Night's Garden")
})

for (const address of ['/puppets/moths', '/puppets/moths/', "/puppets/moth's-march", '/puppets/moth%27s-march']) {
  test(`the old address ${address} leads to where the Project is now`, async ({ page }) => {
    await page.goto(address)
    await expect(page).toHaveURL('/puppets/moth-parade')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Moth Parade')
  })
}

test('the site says which published copy it was built from', async ({ request }) => {
  expect(await (await request.get('/published.json')).json()).toEqual({ number: 1 })
})

// The last one is an Unfinished Project's address.
for (const address of ['/nothing-here', '/puppets/nothing-here', '/puppets/glass-harbor']) {
  test(`${address} says nothing is there and leads back Home`, async ({ page }) => {
    expect((await page.goto(address))?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Not found')
    await page.getByRole('link', { name: 'Back to the home Board' }).click()
    await expect(page).toHaveURL('/')
  })
}

test('a video can be fetched in parts, as phones do', async ({ request }) => {
  const part = await request.get('/media/puppets/moth-parade.mp4', { headers: { range: 'bytes=0-99' } })
  expect(part.status()).toBe(206)
  expect(part.headers()['content-type']).toBe('video/mp4')
  expect((await part.body()).length).toBe(100)
})

// The last two are drawn in the browser, from the empty page.
for (const address of ['/', '/puppets/paper-boats', '/nothing-here', '/edit']) {
  test(`${address} names the site's icons, and each is there`, async ({ page, request }) => {
    await page.goto(address)
    const named = (rel: string) => page.locator(`head link[rel="${rel}"]`)

    await expect(named('icon')).toHaveAttribute('href', '/favicon.ico')
    expect((await request.get('/favicon.ico')).headers()['content-type']).toMatch(/^image\//)

    await expect(named('apple-touch-icon')).toHaveAttribute('href', '/apple-touch-icon.png')
    expect(await sizeOf(page, '/apple-touch-icon.png')).toBe('180x180')

    await expect(named('manifest')).toHaveAttribute('href', '/site.webmanifest')
    const manifest = await (await request.get('/site.webmanifest')).json()
    expect(manifest.name).toBe('Liz Wood')
    for (const icon of manifest.icons) expect(await sizeOf(page, icon.src)).toBe(icon.sizes)
  })
}

/** The size of a picture as the browser reads it, which fails if it isn't one. */
function sizeOf(page: Page, address: string): Promise<string> {
  return page.evaluate(async (src) => {
    const picture = new Image()
    picture.src = src
    await picture.decode()
    return `${picture.naturalWidth}x${picture.naturalHeight}`
  }, address)
}
