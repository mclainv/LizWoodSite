// Numbers and names are those of test-site/draft.ts. Moth Parade has a video
// first and is first in its Category, Night's Garden has several pictures, and
// Paper Boats has a single one and is last.
import { expect, test, type Page } from '@playwright/test'
import { explore, heading, open, sameVisit, windowSize } from './visit.ts'

const main = (page: Page) => page.getByRole('main')
const entries = (page: Page) => page.locator('[data-entry]')
const pager = (page: Page) => page.getByRole('navigation', { name: 'More in Shadow puppets' })
const video = (page: Page) => main(page).locator('video')
const play = (page: Page) => page.getByRole('button', { name: 'Play: Moths crossing a lamp' })

test('the logo is at the top, the explore sign in the corner, and Category and Project lettered below', async ({ page }) => {
  await open(page, '/puppets/paper-boats')
  // Without the scrollbar, where a window has one that takes room.
  const width = await page.evaluate(() => document.body.clientWidth)
  const logo = (await main(page).getByRole('link', { name: 'Liz Wood' }).boundingBox())!
  const sign = (await explore(page).boundingBox())!
  const category = main(page).getByRole('link', { name: 'Shadow puppets', exact: true })
  const crumb = (await category.boundingBox())!
  const name = (await heading(page).boundingBox())!

  expect(Math.abs(logo.x + logo.width / 2 - width / 2)).toBeLessThanOrEqual(1)
  expect(sign.x).toBeLessThan(30)
  expect(sign.y).toBeLessThan(30)
  expect(sign.x + sign.width).toBeLessThan(logo.x)
  expect(crumb.y).toBeGreaterThanOrEqual(logo.y + logo.height)
  expect(name.x).toBeGreaterThan(crumb.x + crumb.width) // after the arrow
  await expect(heading(page).locator('img')).toBeVisible()

  await category.click()
  await expect(page).toHaveURL('/puppets')
  expect(await sameVisit(page)).toBe(true)
})

test('the logo goes Home', async ({ page }) => {
  await open(page, '/puppets/paper-boats')
  await main(page).getByRole('link', { name: 'Liz Wood' }).click()
  await expect(heading(page)).toHaveText('Liz Wood')
  expect(await sameVisit(page)).toBe(true)
})

test('the explore sign stays in the corner as the Gallery scrolls past', async ({ page }) => {
  await open(page, "/puppets/night's-garden")
  const before = await explore(page).boundingBox()
  await page.evaluate(() => window.scrollTo(0, 600))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  expect(await explore(page).boundingBox()).toEqual(before)
})

test('the name and the words of the Description are there to be read, and not shown', async ({ page }) => {
  await open(page, '/puppets/paper-boats')
  await expect(heading(page)).toHaveText('Paper Boats')
  const words = main(page).getByText('A plain Project.')
  await expect(words).toHaveCount(1)
  for (const text of [words, heading(page).getByText('Paper Boats')]) {
    const box = (await text.boundingBox())!
    expect([box.width, box.height]).toEqual([1, 1])
  }
  await expect(main(page).getByRole('button', { name: 'Description of Paper Boats' })).toHaveAccessibleDescription('A plain Project.')
})

test('the words are in the page as it is sent, for search engines', async ({ request }) => {
  const html = await (await request.get('/puppets/paper-boats')).text()
  expect(html).toContain('>A plain Project.<')
  expect(html).toContain('>Paper Boats<')
  expect(html).toContain('alt="Paper boats"')
})

for (const [path, shown] of [
  ['/puppets/moth-parade', ['Moths crossing a lamp', 'Description of Moth Parade', 'Paper moths']],
  ["/puppets/night's-garden", ['A garden at night', "Description of Night's Garden", 'A garden wall', 'A garden gate']],
  ['/puppets/paper-boats', ['Paper boats', 'Description of Paper Boats']],
] as const) {
  test(`the Gallery of ${path} is in order, the Description second, each picture described`, async ({ page }) => {
    await open(page, path)
    const names = await entries(page).evaluateAll((all) =>
      all.map((entry) => entry.querySelector('img')?.alt ?? entry.querySelector('video')?.getAttribute('aria-label')),
    )
    expect(names).toEqual(shown)
    expect(await entries(page).evaluateAll((all) => all.map((entry) => entry.getAttribute('data-entry')))).toEqual(
      shown.map((_, i) => String(i)),
    )
  })
}

test('the Gallery is one centred column, the full width on a phone', async ({ page }) => {
  await open(page, "/puppets/night's-garden")
  const width = await page.evaluate(() => document.body.clientWidth)
  const column = width < 760 ? width : Math.min(920, (await windowSize(page)).width * 0.62)
  const boxes = await entries(page).evaluateAll((all) => all.map((entry) => entry.getBoundingClientRect().toJSON() as DOMRect))
  for (const [i, box] of boxes.entries()) {
    expect(Math.abs(box.width - column)).toBeLessThanOrEqual(1)
    expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThanOrEqual(1)
    if (i > 0) expect(box.y).toBeGreaterThanOrEqual(boxes[i - 1]!.bottom - 1)
  }
})

test('every picture keeps its place before it arrives, and those further down wait to be neared', async ({ page }) => {
  let arrive = () => {}
  const held = new Promise<void>((done) => (arrive = done))
  await page.route('**/cdn-cgi/image/**', async (route) => {
    await held
    await route.continue()
  })
  await page.goto("/puppets/night's-garden", { waitUntil: 'domcontentloaded' })
  const heights = () => entries(page).evaluateAll((all) => all.map((entry) => entry.getBoundingClientRect().height))
  const widths = () => entries(page).evaluateAll((all) => all.map((entry) => entry.getBoundingClientRect().width))

  const column = (await widths())[0]!
  // Their own proportions: 60 x 80, 1200 x 400, 1200 x 800, 600 x 900.
  const places = [4 / 3, 1 / 3, 2 / 3, 1.5].map((ratio) => column * ratio)
  const before = await heights()
  for (const [i, height] of before.entries()) expect(Math.abs(height - places[i]!)).toBeLessThanOrEqual(1)
  expect(await entries(page).locator('img').evaluateAll((all) => all.map((img) => img.getAttribute('loading')))).toEqual([
    null,
    'lazy',
    'lazy',
    'lazy',
  ])

  arrive()
  await page.waitForLoadState('networkidle')
  for (const [i, height] of (await heights()).entries()) expect(height).toBeCloseTo(before[i]!, 0)
})

test('pictures are fetched in the size they are drawn', async ({ page }) => {
  await open(page, "/puppets/night's-garden")
  const wall = page.getByRole('img', { name: 'A garden wall' })
  await wall.scrollIntoViewIfNeeded()
  await expect(wall).toHaveJSProperty('complete', true)
  const [drawn, fetched] = await wall.evaluate((img: HTMLImageElement) => [
    img.getBoundingClientRect().width * window.devicePixelRatio,
    img.currentSrc,
  ] as const)
  const enough = [120, 240, 480, 960, 1920].find((width) => width >= drawn) ?? 1920
  expect(fetched).toContain(`/cdn-cgi/image/width=${enough},`)
})

test('the first Project offers its Category on one side and the next Project on the other', async ({ page }) => {
  await open(page, '/puppets/moth-parade')
  await expect(pager(page).getByRole('link')).toHaveCount(2)
  await expect(pager(page).getByRole('link').nth(0)).toHaveAccessibleName('Back to Shadow puppets')
  await expect(pager(page).getByRole('link').nth(1)).toHaveAccessibleName("Next: Night's Garden")

  await pager(page).getByRole('link', { name: 'Back to Shadow puppets' }).click()
  await expect(page).toHaveURL('/puppets')
  expect(await sameVisit(page)).toBe(true)
})

test('the end of a Gallery leads to the next Project, from its top, and back again', async ({ page }) => {
  await open(page, "/puppets/night's-garden")
  await expect(pager(page).getByRole('link').nth(0)).toHaveAccessibleName('Previous: Moth Parade')

  await pager(page).getByRole('link', { name: 'Next: Paper Boats' }).click()
  await expect(heading(page)).toHaveText('Paper Boats')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)

  await expect(pager(page).getByRole('link').nth(1)).toHaveAccessibleName('Back to Shadow puppets') // the last one
  await pager(page).getByRole('link', { name: "Previous: Night's Garden" }).click()
  await expect(heading(page)).toHaveText("Night's Garden")
  await expect(page).toHaveURL("/puppets/night's-garden")
  expect(await sameVisit(page)).toBe(true)
})

test('the arrows at the end of a Gallery point back and onward', async ({ page }) => {
  await open(page, "/puppets/night's-garden")
  const arrows = pager(page).locator('img[alt=""]') // drawn pointing up
  await expect(arrows.first()).toHaveCSS('rotate', '-90deg')
  await expect(arrows.last()).toHaveCSS('rotate', '90deg')
})

test('one root holds the whole page, and the menu and the viewer are outside it', async ({ page }) => {
  await open(page, '/puppets/paper-boats')
  await expect(page.locator('main')).toHaveCount(1)
  for (const part of [explore(page), main(page).getByRole('link', { name: 'Liz Wood' }), heading(page), entries(page).first(), pager(page)]) {
    expect(await part.evaluate((element) => element.closest('main') !== null)).toBe(true)
  }
  await entries(page).first().getByRole('button').click()
  expect(await page.locator('dialog').evaluateAll((all) => all.some((dialog) => dialog.closest('main')))).toBe(false)
})

/** Some builds of the test browsers cannot decode a video: WebKit's on Windows, for one. */
async function needsDecoding(page: Page) {
  await page.waitForFunction(() => {
    const element = document.querySelector('video')!
    return element.readyState > 0 || element.error !== null
  })
  test.skip(await video(page).evaluate((element: HTMLVideoElement) => element.error !== null), 'This browser cannot decode the video')
}

test('a video asks for a still frame and waits to be pressed', async ({ page }) => {
  await open(page, '/puppets/moth-parade')
  await expect(video(page)).toHaveAttribute('src', '/media/puppets/moth-parade.mp4#t=0.001')
  await expect(video(page)).toHaveAttribute('preload', 'metadata')
  await expect(video(page)).not.toHaveAttribute('controls')
  await expect(video(page)).not.toHaveAttribute('autoplay')
  await expect(video(page)).toHaveJSProperty('paused', true)
  await expect(play(page)).toBeVisible()
})

test('its still frame is drawn before it is pressed', async ({ page }) => {
  await open(page, '/puppets/moth-parade')
  await needsDecoding(page)
  // HAVE_CURRENT_DATA: there is a frame to draw.
  await expect.poll(() => video(page).evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(2)
  await expect(video(page)).toHaveJSProperty('paused', true)
})

test('pressed, it plays where it is, with sound', async ({ page }) => {
  await open(page, '/puppets/moth-parade')
  await needsDecoding(page)
  await video(page).evaluate((element: HTMLVideoElement) =>
    element.addEventListener('play', () => (element.dataset.played = element.muted ? 'muted' : 'aloud')),
  )

  await play(page).click()
  await expect(video(page)).toHaveAttribute('data-played', 'aloud')
  await expect(video(page)).toHaveAttribute('controls')
  await expect(video(page)).not.toHaveAttribute('loop')
  await expect(play(page)).toHaveCount(0)
  await expect(video(page)).toBeFocused()
})

test('a video keeps its place, and plays where it is', async ({ page }) => {
  await open(page, '/puppets/moth-parade')
  await expect(video(page)).toHaveAttribute('playsinline')
  const box = (await video(page).boundingBox())!
  expect(Math.abs(box.height - (box.width * 36) / 64)).toBeLessThanOrEqual(1)
})

test('Gallery pictures and the play button show the pointing hand', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Pointers')
  await open(page, '/puppets/moth-parade')
  await expect(page.getByRole('button', { name: 'Paper moths' })).toHaveCSS('cursor', /10 0, pointer/)
  await expect(play(page)).toHaveCSS('cursor', /10 0, pointer/)
})

test('its main picture is fetched as an Item that opens it comes into view on a Board', async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    const made: HTMLImageElement[] = []
    Object.assign(window, {
      made,
      Image: class extends Image {
        constructor() {
          super()
          made.push(this)
        }
      },
    })
  })
  const fetched = () =>
    page.evaluate(() =>
      (window as unknown as { made: HTMLImageElement[] }).made.map((image) => image.complete && decodeURI(image.currentSrc)),
    )
  const garden = expect.stringContaining("/puppets/night's-garden.PNG")
  const boats = expect.stringContaining('/puppets/paper-boats.png')

  await open(page, '/puppets')
  // Moth Parade begins with a video, which is not fetched ahead.
  if (isMobile) {
    await expect.poll(fetched).toEqual([garden])
    await page.locator('[data-piece="puppets-boats"]').scrollIntoViewIfNeeded()
  }
  await expect.poll(fetched).toHaveLength(2)
  expect(await fetched()).toEqual(expect.arrayContaining([garden, boats]))
})
