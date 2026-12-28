import { expect, test } from '@playwright/test'
import { expectBox, onScreen, piece, pieceAt, type Box, type Screen } from './board.ts'

// Home on the test site. A tilted Item, its Pin and a Label, as each Arrangement
// has them.
const desktop: Record<'item' | 'pin' | 'label', Box> = {
  item: [263.39, 289.78, 313.22, 220.44], // 300 by 200, turned 4 degrees about 420, 400
  pin: [392.38, 288.87, 42.69, 42.69], // 40 across, 90 up the tilted picture from its centre
  label: [300, 604, 240, 72],
}
const phone: typeof desktop = {
  item: [25.59, 186.52, 208.81, 146.96], // 200 by 133.3 about 130, 260
  pin: [104.47, 178.8, 42.69, 42.69],
  label: [40, 413, 180, 54],
}

// Wider than tall: the whole 1500 by 860 Board, as large as fits, in the middle.
const wide: Screen[] = [
  { name: '1500 by 860', width: 1500, height: 860, unit: 1, left: 0 },
  { name: '1280 by 720', width: 1280, height: 720, unit: 0.837209, left: 12.09 },
  { name: '1920 by 1080', width: 1920, height: 1080, unit: 1.255814, left: 18.14 },
]
const sideways: Screen = { name: 'a phone held sideways', width: 844, height: 390, unit: 0.453488, left: 81.88 }
// Upright: the 390 wide Board at the screen's width, up to 600 px.
const upright: Screen[] = [
  { name: 'a 390 by 844 phone', width: 390, height: 844, unit: 1, left: 0 },
  { name: 'an 820 by 1180 tablet', width: 820, height: 1180, unit: 1.538462, left: 110 },
]

const screens = [
  ...wide.map((screen) => ({ screen, boxes: desktop, handheld: false })),
  { screen: sideways, boxes: desktop, handheld: true },
  ...upright.map((screen) => ({ screen, boxes: phone, handheld: true })),
]

// The stylesheets do the placing, so one page serves for every size.
for (const javaScriptEnabled of [true, false]) {
  test.describe(javaScriptEnabled ? 'with scripts' : 'before any script runs', () => {
    test.use({ javaScriptEnabled })

    test('a tilted Item, its Pin and a Label are in their places on every screen', async ({ page, isMobile }) => {
      await page.goto('/')
      // Each size is tried in the browsers that have screens like it.
      for (const { screen, boxes } of screens.filter(({ handheld }) => handheld === isMobile)) {
        await test.step(`on ${screen.name}`, async () => {
          await page.setViewportSize(screen)
          await expectBox(piece(page, 'home-moth'), onScreen(screen, boxes.item))
          await expectBox(page.getByRole('button', { name: 'Unpin Paper moths' }), onScreen(screen, boxes.pin))
          await expectBox(piece(page, 'home-label'), onScreen(screen, boxes.label))
        })
      }
    })
  })
}

test('a screen wider than it is tall shows the whole desktop Board and nothing to scroll', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The window sizes of a computer')
  await page.setViewportSize({ width: 800, height: 700 }) // the Board is 800 by 458.7, 120.7 down
  await page.goto('/')

  await expectBox(piece(page, 'home-label'), [160, 442.82, 128, 38.4])
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([800, 700])
})

test('an upright screen scrolls down to 104 units below the lowest piece', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Upright screens')
  await page.setViewportSize({ width: 390, height: 600 })
  // Lowest is a 230 by 115 Item about 195, 900: the one below it opens an
  // Unfinished Project, so is not published. The Board is 1061.5 tall.
  await page.goto('/puppets')

  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([390, 1062])
})

test('Items, Labels and other Fixtures share one stacking order', async ({ page, isMobile }) => {
  test.skip(isMobile, 'One Arrangement is enough')
  await page.goto('/')
  expect(await pieceAt(page, 500, 440)).toBe('home-moon') // over the moths
  expect(await pieceAt(page, 280, 320)).toBe('home-moth')
})

test('a Decoration shows only in its own Arrangement', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Turning a window is enough')
  await page.goto('/')
  await expect(piece(page, 'home-star-desktop')).toBeVisible()
  await expect(piece(page, 'home-star-phone')).toBeHidden()

  await page.setViewportSize({ width: 600, height: 860 })
  await expect(piece(page, 'home-star-desktop')).toBeHidden()
  await expect(piece(page, 'home-star-phone')).toBeVisible()
})

const sizeOf = (width: number, file: string) =>
  `http://localhost:4600/cdn-cgi/image/width=${width},quality=75,format=auto,onerror=redirect/media/${file}`

// The words are 700 units wide on the desktop Board, and their file 1,200 px.
for (const [width, height, fetched] of [
  [1500, 860, 960], // 700 px
  [900, 860, 480], // 420 px
  [2100, 860, 960], // the height decides: still 700 px
  [2400, 1376, 1920], // 1,120 px: the file at its full 1,200
] as const) {
  test(`a window of ${width} by ${height} fetches the smallest size that is sharp`, async ({ browser, isMobile }) => {
    test.skip(isMobile, 'The window decides, not the device')
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
    await page.goto('/about')
    await expect(page.getByRole('img', { name: 'Words about the artist' })).toHaveJSProperty('currentSrc', sizeOf(fetched, 'about/words-wide.png'))
    await page.close()
  })
}

test('a sharper screen fetches a larger size', async ({ browser, isMobile }) => {
  test.skip(isMobile, 'The window decides, not the device')
  const page = await browser.newPage({ viewport: { width: 900, height: 860 }, deviceScaleFactor: 2 })
  await page.goto('/about')
  await expect(page.getByRole('img', { name: 'Words about the artist' })).toHaveJSProperty('currentSrc', sizeOf(960, 'about/words-wide.png')) // 840 px
  await page.close()
})

test('a Pin keeps its place until its picture arrives', async ({ page, isMobile }) => {
  test.skip(isMobile, 'One size is enough')
  await page.route(/pink-pin/, () => {}) // never answered
  await page.goto('/', { waitUntil: 'commit' })
  await expectBox(page.getByRole('button', { name: 'Unpin Paper moths' }), desktop.pin)
})

test('pieces of the other Arrangement are not fetched', async ({ page }) => {
  const fetched: string[] = []
  page.on('request', (request) => fetched.push(new URL(request.url()).pathname.replace(/^.*\/media\//, '')))
  await page.goto('/', { waitUntil: 'networkidle' })
  const upright = await page.evaluate(() => matchMedia('(orientation: portrait)').matches)
  expect(fetched.filter((file) => file.startsWith('stars/'))).toEqual([upright ? 'stars/star-phone.png' : 'stars/star.png'])
})

test('an upright screen shows the phone picture where a piece has one', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Turning a window is enough')
  await page.goto('/about')
  const words = page.getByRole('img', { name: 'Words about the artist' })
  const file = () => words.evaluate((image: HTMLImageElement) => image.currentSrc.replace(/^.*\/media\//, ''))
  await expect.poll(file).toBe('about/words-wide.png')
  await expectBox(words, [550, 313.33, 700, 233.33])

  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(file).toBe('about/words-phone.png')
  await expectBox(words, [55, 151.2, 280, 537.6])
})

test('the paper fills the window, however far a Board is scrolled', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 500 }) // upright enough to scroll: /puppets is 1633 tall
  await page.goto('/puppets')
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(page.locator('[data-paper]')).toHaveCSS('background-image', /paper.*\.jpg/)
  await expectBox(page.locator('[data-paper]'), [0, 0, 600, 500])
})

// The Header and the Credit sit in the same places on every Board.
for (const [path, phoneBoardHeight] of [['/', 571], ['/puppets', 1061.5], ['/about', 1125.74]] as const) {
  test(`${path} has the Header and the Credit in their places`, async ({ page, isMobile }) => {
    if (isMobile) await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(path)
    const places: Box[] = isMobile
      ? [[8, 6, 74, 74], [118, 8, 154, 108.57], [308, 6, 76, 76], [20, phoneBoardHeight - 80, 350, 13.13]]
      : [[18, 8, 125, 125], [652, 26, 196, 138.18], [1322, 1, 152, 152], [370, 816, 760, 28.5]]

    await expectBox(page.getByRole('button', { name: 'Explore' }), places[0]!)
    await expectBox(page.getByRole('link', { name: 'Liz Wood' }), places[1]!)
    await expectBox(page.getByRole('link', { name: "Let's talk" }), places[2]!)
    await expectBox(page.getByRole('img', { name: /^Site designed in collaboration/ }), places[3]!)
    await expect(page.getByRole('link', { name: "Let's talk" })).toHaveAttribute('href', 'mailto:lizwood224@gmail.com')
  })
}
