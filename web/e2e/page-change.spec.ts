// "Unpinned": how one public page replaces another. Names are those of
// test-site/draft.ts. The motion is a second or so, so most tests here hold it
// still and wind its clock, and this machine's speed does not come into it.
import { expect, test, type Page } from '@playwright/test'
import { boxOf, expectBox, piece, type Box } from './board.ts'
import { explore, heading, menu, open, sameVisit } from './visit.ts'

/** Where the pictures of the page being left are while it gives way. */
const leaving = (page: Page) => page.locator('[data-unpinned] > *')
const leavingPicture = (page: Page, file: string) => page.locator(`[data-unpinned] > :has(img[src*="${file}"])`)
const first = (page: Page) => page.locator('[data-entry="0"] img')

/** Counts the changes of page that are given the motion. */
async function watch(page: Page) {
  await page.addInitScript(() => {
    let filled = false
    Object.assign(window, { motions: 0 })
    new MutationObserver(() => {
      const now = !!document.querySelector('[data-unpinned] > *')
      if (now && !filled) (window as unknown as { motions: number }).motions++
      filled = now
    }).observe(document, { childList: true, subtree: true })
  })
}
const motions = (page: Page) => page.evaluate(() => (window as unknown as { motions: number }).motions)

/** From now on a motion is set up and then stands at its first moment. */
const hold = (page: Page) =>
  page.evaluate(() => {
    Animation.prototype.play = () => {}
  })

/** Puts a held motion's clock this many milliseconds on. */
const wind = (page: Page, ms: number) =>
  page.evaluate((ms) => {
    for (const animation of document.getAnimations()) {
      if (!(animation instanceof CSSAnimation || animation instanceof CSSTransition)) animation.currentTime = ms
    }
  }, ms)

const moving = (page: Page) =>
  page.evaluate(
    () => document.getAnimations().filter((a) => !(a instanceof CSSAnimation || a instanceof CSSTransition)).length,
  )

/** The change is over: one page in the document, at rest, and nothing left of the one before. */
async function settled(page: Page) {
  await expect(leaving(page)).toHaveCount(0)
  await expect.poll(() => moving(page)).toBe(0)
  await expect(page.locator('main')).toHaveCount(1)
  await expect(page.locator('main')).not.toHaveAttribute('style', /./)
}

/** Holds back every picture whose address has this in it, until it is let go. */
async function withhold(page: Page, file: string) {
  let letGo = () => {}
  const held = new Promise<void>((done) => (letGo = done))
  await page.route(`**/*${file}*`, async (route) => {
    await held
    await route.continue()
  })
  return letGo
}

/**
 * Makes the main picture of a Project late: until it is let go, or until this
 * many ms into the change. It is make-believe, because the test site's pictures
 * are so small that the Item's and the Gallery's are one file.
 */
async function withholdMain(page: Page, after?: number) {
  await page.addInitScript((after) => {
    const late = (img: Element) => !(window as { arrived?: boolean }).arrived && !!img.closest('[data-entry="0"]')
    const complete = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'complete')!
    Object.defineProperty(HTMLImageElement.prototype, 'complete', {
      get(this: HTMLImageElement) {
        return !late(this) && (complete.get!.call(this) as boolean)
      },
    })
    const decode = Reflect.get(HTMLImageElement.prototype, 'decode') as (this: HTMLImageElement) => Promise<void>
    HTMLImageElement.prototype.decode = function () {
      return late(this) ? new Promise<void>(() => {}) : decode.call(this)
    }
    Object.assign(window, {
      arrive() {
        Object.assign(window, { arrived: true, arrivedAt: performance.now() })
        document.querySelector('[data-entry="0"] img')!.dispatchEvent(new Event('load'))
      },
    })
    // When the first motion was made, and when it was begun.
    const animate = Reflect.get(Element.prototype, 'animate') as (this: Element, ...given: unknown[]) => Animation
    Element.prototype.animate = function (...given) {
      if (!('madeAt' in window)) {
        Object.assign(window, { madeAt: performance.now() })
        if (after !== undefined) setTimeout(() => (window as unknown as { arrive: () => void }).arrive(), after)
      }
      return animate.apply(this, given)
    }
    const play = Reflect.get(Animation.prototype, 'play') as (this: Animation) => void
    Animation.prototype.play = function () {
      if (!('begunAt' in window)) Object.assign(window, { begunAt: performance.now() })
      play.call(this)
    }
  }, after)
  return () => page.evaluate(() => (window as unknown as { arrive: () => void }).arrive())
}

/** What `withholdMain` noted, in ms. */
const times = (page: Page, ...names: string[]) =>
  page.evaluate((names) => names.map((name) => (window as unknown as Record<string, number | undefined>)[name]), names)

async function press(page: Page, { x, y }: { x: number; y: number }, isMobile: boolean) {
  if (isMobile) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
}

const centre = ([x, y, width, height]: Box) => ({ x: x + width / 2, y: y + height / 2 })

test.describe('which changes are given the motion', () => {
  test.beforeEach(({ page }) => watch(page))

  test('every change between public pages, each ending on the right page', async ({ page }) => {
    await open(page, '/')
    expect(await motions(page)).toBe(0) // not the first page of a visit
    const link = (name: string | RegExp) => page.getByRole('main').getByRole('link', { name })
    let made = 0
    async function arrive(change: () => Promise<unknown>, address: string, title: string) {
      await change()
      await expect(page).toHaveURL(address)
      await expect(heading(page)).toHaveText(title)
      await expect.poll(() => motions(page)).toBe(++made)
      await settled(page)
    }

    await arrive(() => link('Shadow puppets').click(), '/puppets', 'Shadow puppets') // Board to Board
    await arrive(() => link('A garden at night').click(), "/puppets/night's-garden", "Night's Garden") // to a Project
    await arrive(() => link(/^Next/).click(), '/puppets/paper-boats', 'Paper Boats') // Project to Project
    await arrive(() => link('Shadow puppets').first().click(), '/puppets', 'Shadow puppets') // from a Project
    await arrive(
      async () => {
        await explore(page).click()
        await menu(page).getByRole('link', { name: 'About' }).click()
      },
      '/about',
      'About',
    )
    await arrive(() => page.goBack(), '/puppets', 'Shadow puppets')
    await arrive(() => page.goBack(), '/puppets/paper-boats', 'Paper Boats')
    await arrive(() => page.goForward(), '/puppets', 'Shadow puppets')
    await arrive(() => page.getByRole('link', { name: 'Liz Wood' }).first().click(), '/', 'Liz Wood')
    expect(await sameVisit(page)).toBe(true)
  })

  test('not to or from the not-found page', async ({ page }) => {
    await page.goto('/nothing-here')
    await page.getByRole('link', { name: 'Back to the home Board' }).click()
    await expect(heading(page)).toHaveText('Liz Wood')
    await page.goBack()
    await expect(heading(page)).toHaveText('Not found')
    expect(await motions(page)).toBe(0)
    await expect(leaving(page)).toHaveCount(0)
  })

  test('not with reduced motion, where the page simply changes', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page, '/puppets')
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect(heading(page)).toHaveText("Night's Garden")
    await page.goBack()
    await expect(heading(page)).toHaveText('Shadow puppets')
    expect(await motions(page)).toBe(0)
    expect(await moving(page)).toBe(0)
  })

  test('not in a browser that cannot animate, where the page simply changes', async ({ page }) => {
    await page.addInitScript(() => {
      delete (Element.prototype as Partial<Element>).animate
    })
    await open(page, '/puppets')
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect(heading(page)).toHaveText("Night's Garden")
    expect(await motions(page)).toBe(0)
    await settled(page)
  })

  test('nor left half done by one that fails part way', async ({ page }) => {
    await page.addInitScript(() => {
      const animate = Reflect.get(Element.prototype, 'animate') as Element['animate']
      let made = 0
      Element.prototype.animate = function (...how) {
        if (++made > 3) throw new Error('No more animations')
        return animate.apply(this, how)
      }
    })
    await open(page, '/puppets')
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect(heading(page)).toHaveText("Night's Garden")
    await settled(page)
    await expect(first(page)).toHaveCSS('opacity', '1')
  })
})

test.describe('the pictures', () => {
  test('the pressed one stays where it is, and fades as the first of its Project comes', async ({ page }) => {
    await open(page, '/puppets')
    const link = page.getByRole('link', { name: 'A garden at night' })
    await link.scrollIntoViewIfNeeded() // which the click would do
    const item = await boxOf(piece(page, 'puppets-garden'))
    await hold(page)
    await link.click()
    const copy = leavingPicture(page, 'puppets/night')
    await expect(copy).toHaveCount(1)

    await wind(page, 300)
    await expect(copy).toHaveCSS('opacity', '1')
    await expectBox(copy, item)
    await wind(page, 1000)
    await expect(copy).toHaveCSS('opacity', '0')
    await expectBox(copy, item)
  })

  test('those of a Project fade in where they are, and do not travel', async ({ page }) => {
    /** How many are on their way, how many of those ever stand anywhere but in their place, and how solid they are at the start and the end. */
    const arriving = () =>
      page.evaluate(() => {
        const entries = [...document.querySelectorAll('[data-entry]')].filter((entry) => entry.getAnimations().length > 0)
        const travelled = new Set<Element>()
        const solid: string[] = []
        for (let ms = 0; ms <= 2000; ms += 20) {
          for (const animation of document.getAnimations()) animation.currentTime = ms
          for (const entry of entries) if (getComputedStyle(entry).transform !== 'none') travelled.add(entry)
          if (ms === 0 || ms === 2000) solid.push(...new Set(entries.map((entry) => getComputedStyle(entry).opacity)))
        }
        return { some: entries.length > 0, travelled: travelled.size, solid }
      })
    const faded = { some: true, travelled: 0, solid: ['0', '1'] }

    await open(page, '/puppets')
    await hold(page)
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect(heading(page)).toHaveText("Night's Garden")
    await expect(leaving(page)).not.toHaveCount(0)
    expect(await arriving()).toEqual(faded)

    await page.getByRole('link', { name: /^Next/ }).click()
    await expect(heading(page)).toHaveText('Paper Boats')
    await expect(leaving(page)).not.toHaveCount(0)
    expect(await arriving()).toEqual(faded)

    await page.goBack()
    await expect(heading(page)).toHaveText("Night's Garden")
    await expect(leaving(page)).not.toHaveCount(0)
    expect(await arriving()).toEqual(faded)
  })

  test('an Item turns once into its place on a Board, and does not swing', async ({ page }) => {
    /** For each Item on its way, how far it is turned from where it ends, all along. */
    const turns = () =>
      page.evaluate(() => {
        const items = [...document.querySelectorAll('[data-kind="item"]')].filter((item) => item.getAnimations().length > 0)
        const turns = items.map((): number[] => [])
        for (let ms = 0; ms <= 2000; ms += 20) {
          for (const animation of document.getAnimations()) animation.currentTime = ms
          items.forEach((item, i) => {
            const { a, b } = new DOMMatrix(getComputedStyle(item).transform)
            turns[i]!.push((Math.atan2(b, a) * 180) / Math.PI)
          })
        }
        return turns
      })
    async function expectOneTurn() {
      const all = await turns()
      expect(all.length).toBeGreaterThan(0)
      for (const degrees of all) {
        const side = Math.sign(degrees[0]!)
        const left = degrees.map((one) => one * side)
        expect(left[0]).toBeGreaterThan(2)
        expect(left.at(-1)).toBeCloseTo(0, 1)
        // It only ever comes nearer to hanging straight.
        for (const [i, now] of left.entries()) expect(now).toBeLessThanOrEqual((left[i - 1] ?? Infinity) + 0.05)
      }
    }

    await open(page, '/about')
    await hold(page)
    await page.getByRole('link', { name: 'Liz Wood' }).first().click()
    await expect(heading(page)).toHaveText('Liz Wood')
    await expect(leaving(page)).not.toHaveCount(0)
    await expectOneTurn()

    // Only pictures that have been seen can fall.
    await page.waitForFunction(() => [...document.images].every((image) => image.complete || image.loading === 'lazy'))
    await page.getByRole('main').getByRole('link', { name: 'Shadow puppets' }).click()
    await expect(heading(page)).toHaveText('Shadow puppets')
    await expect(leaving(page)).not.toHaveCount(0)
    await page.goBack()
    await expect(heading(page)).toHaveText('Liz Wood')
    await expect(leaving(page)).not.toHaveCount(0)
    await expectOneTurn()
  })

  test('going back, the first picture returns to its Item', async ({ page }) => {
    await open(page, '/puppets')
    // Scrolled now, where a phone has to be, and it is this scroll that going back restores.
    await page.getByRole('link', { name: 'A garden at night' }).scrollIntoViewIfNeeded()
    const item = await boxOf(piece(page, 'puppets-garden'))
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect(heading(page)).toHaveText("Night's Garden")
    await settled(page)

    await hold(page)
    await page.goBack()
    const copy = leavingPicture(page, 'puppets/night')
    await expect(copy).toHaveCount(1)
    await wind(page, 660)
    await expectBox(copy, item)
  })

  test('a dragged Item falls from where it was left, and an unpinned one is gone', async ({ page, isMobile }) => {
    test.skip(isMobile, 'A finger does not drag yet (issue #11)')
    await open(page, '/')
    await page.mouse.move(300, 340)
    await page.mouse.down()
    await page.mouse.move(150, 250, { steps: 4 }) // up and left, clear of the moon's Pin
    await page.mouse.up()
    const left = await boxOf(piece(page, 'home-moth'))
    await page.getByRole('button', { name: 'Unpin A paper moon' }).click()
    await expect(piece(page, 'home-moon')).toHaveCount(0)

    await hold(page)
    await page.getByRole('link', { name: 'Shadow puppets' }).click()
    await expect(leavingPicture(page, 'moth-parade.png')).toHaveCount(1)
    await expectBox(leavingPicture(page, 'moth-parade.png'), left)
    await expect(leavingPicture(page, 'cut-out-moon')).toHaveCount(0)

    // And it is down and out of the window at the end.
    await wind(page, 3000)
    expect((await boxOf(leavingPicture(page, 'moth-parade.png')))[1]).toBeGreaterThan(page.viewportSize()!.height)
  })

  test('the page being left is shown as it was scrolled', async ({ page }) => {
    await open(page, "/puppets/night's-garden")
    await page.getByRole('link', { name: /^Next/ }).scrollIntoViewIfNeeded()
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500)
    // One that had not arrived was never seen, and has no likeness.
    await expect(page.locator('[data-entry="3"] img')).toHaveJSProperty('complete', true)
    const last = await boxOf(page.locator('[data-entry="3"] img'))

    await hold(page)
    await page.getByRole('link', { name: /^Next/ }).click()
    await expect(leavingPicture(page, 'garden-tall')).toHaveCount(1)
    await expectBox(leavingPicture(page, 'garden-tall'), last)
  })

  test('the copy of the page being left cannot be read, pressed or played, and fetches nothing', async ({ page }) => {
    await open(page, '/puppets/moth-parade')
    await expect(first(page)).toHaveCount(0) // the first of this Gallery is its video
    await page.waitForFunction(() => [...document.images].every((img) => img.complete || img.loading === 'lazy'))
    const asked: string[] = []
    page.on('request', (request) => asked.push(request.url()))

    await hold(page)
    // By a link at the top, so that the video is still in view as it goes.
    await page.getByRole('main').getByRole('link', { name: 'Shadow puppets', exact: true }).click()
    await expect(leaving(page).first()).toBeAttached()
    const layer = page.locator('[data-unpinned]')
    await expect(layer).toHaveAttribute('aria-hidden', 'true')
    await expect(layer).toHaveAttribute('inert')
    await expect(layer).toHaveCSS('pointer-events', 'none')
    await expect(layer.locator('a, button, video, audio, source, [id], h1, main, nav, header, footer')).toHaveCount(0)
    await expect(layer.locator('canvas')).toHaveCount(1) // the video, as it stood
    await expect(layer.locator('img:not([alt=""])')).toHaveCount(0)
    // Only the next page's own pictures: none of those left behind is asked for again.
    expect(asked.filter((url) => url.includes('logo') || url.includes('explore'))).toEqual([])
    expect(asked.filter((url) => url.endsWith('.mp4'))).toEqual([])
  })
})

test.describe('it never holds the visitor up', () => {
  test('Back three times quickly ends on the right page', async ({ page }) => {
    await open(page, '/')
    await page.getByRole('link', { name: 'Shadow puppets' }).click()
    await expect(heading(page)).toHaveText('Shadow puppets')
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect(heading(page)).toHaveText("Night's Garden")
    await page.getByRole('link', { name: /^Next/ }).click()
    await expect(heading(page)).toHaveText('Paper Boats')

    await page.evaluate(async () => {
      for (let i = 0; i < 3; i++) {
        history.back()
        await new Promise((done) => setTimeout(done, 60))
      }
    })
    await expect(page).toHaveURL('/')
    await expect(heading(page)).toHaveText('Liz Wood')
    await settled(page)
    expect(await sameVisit(page)).toBe(true)
  })

  test('the next change of page finishes the one under way', async ({ page }) => {
    await open(page, '/puppets')
    await hold(page)
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect(leavingPicture(page, 'puppets/night')).toHaveCount(1)
    await page.goBack()
    await expect(heading(page)).toHaveText('Shadow puppets')
    // One change's worth of copies, those of the page just left.
    await expect(leavingPicture(page, 'puppets/night')).toHaveCount(1)
    await expect(leavingPicture(page, 'paper-boats')).toHaveCount(0)
  })

  test('a press on a sign that is still sliding works it', async ({ page, isMobile }) => {
    await open(page, '/puppets')
    const before = await boxOf(page.getByRole('link', { name: 'Liz Wood' }))
    await hold(page)
    // An Item near the top, so that a phone need not scroll the logo away to press it.
    await page.getByRole('link', { name: 'Paper moths' }).click()
    await expect(leaving(page).first()).toBeAttached()
    // Held at the start, the logo is still where the Board had it.
    const logo = page.getByRole('link', { name: 'Liz Wood' }).locator('img')
    await expectBox(logo, before)

    await press(page, centre(before), isMobile)
    await expect(heading(page)).toHaveText('Liz Wood')
  })

  test('a press on the explore sign during the change opens the menu', async ({ page, isMobile }) => {
    await open(page, '/puppets')
    await hold(page)
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect(leaving(page).first()).toBeAttached()
    await press(page, centre(await boxOf(explore(page).locator('img'))), isMobile)
    await expect(menu(page)).toBeVisible()
    await settled(page)
  })

  test('a press on a picture still on its way opens what it opens', async ({ page, isMobile }) => {
    await open(page, '/')
    await hold(page)
    await page.getByRole('link', { name: 'Shadow puppets' }).click()
    await expect(leaving(page).first()).toBeAttached()
    await wind(page, 600) // pinned on, and still swinging
    await press(page, centre(await boxOf(piece(page, 'puppets-moth'))), isMobile)
    await expect(heading(page)).toHaveText('Moth Parade')
  })

  test('a press on bare paper finishes it', async ({ page, isMobile }) => {
    await open(page, '/puppets')
    await hold(page)
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect(leaving(page).first()).toBeAttached()
    await press(page, { x: page.viewportSize()!.width - 8, y: page.viewportSize()!.height - 8 }, isMobile)
    await settled(page)
    await expect(heading(page)).toHaveText("Night's Garden")
  })

  test('a press after it is over moves nothing', async ({ page }) => {
    await open(page, '/')
    await page.getByRole('link', { name: 'Shadow puppets' }).click()
    await expect(heading(page)).toHaveText('Shadow puppets')
    await settled(page)
    const item = await boxOf(piece(page, 'puppets-moth'))
    // Pressed and not yet let go.
    await page.getByRole('link', { name: 'Paper moths' }).dispatchEvent('pointerdown', { button: 0 })
    expect(await moving(page)).toBe(0)
    expect(await boxOf(piece(page, 'puppets-moth'))).toEqual(item)
  })

  test('scrolling finishes it', async ({ page }) => {
    await open(page, '/puppets')
    await hold(page)
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect(leaving(page).first()).toBeAttached()
    await page.evaluate(() => window.scrollTo(0, 400))
    await settled(page)
  })
})

test.describe('pictures that are slow to arrive', () => {
  test.beforeEach(({ page }) => watch(page))

  test('those further down are not waited for', async ({ page }) => {
    await withhold(page, 'garden-tall')
    await open(page, '/puppets')
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect.poll(() => motions(page)).toBe(1)
    await settled(page)
  })

  test('one that is late is pinned on when it comes, and holds up none of the others', async ({ page }) => {
    const letGo = await withhold(page, 'moth-parade.png')
    await page.goto('/about')
    await explore(page).click()
    await menu(page).getByRole('link', { name: 'Shadow puppets' }).click()
    await expect.poll(() => motions(page)).toBe(1)

    // The first page has fallen and the rest of the next one is in its place.
    const late = piece(page, 'puppets-moth')
    const still = (id: string) => piece(page, id).evaluate((element) => element.getAnimations().length)
    await expect.poll(() => still('puppets-garden')).toBe(0)
    await expect(piece(page, 'puppets-garden')).toHaveCSS('opacity', '1')
    await expect(late).toHaveCSS('opacity', '0')

    letGo()
    await expect(late).toHaveCSS('opacity', '1')
    await settled(page)
  })

  test('one that never comes is not waited for longer than a few seconds', async ({ page }) => {
    await withhold(page, 'moth-parade.png')
    await page.goto('/about')
    await explore(page).click()
    await menu(page).getByRole('link', { name: 'Shadow puppets' }).click()
    await expect.poll(() => motions(page)).toBe(1)
    await expect(leaving(page)).toHaveCount(0, { timeout: 9000 })
    await settled(page)
    await expect(piece(page, 'puppets-moth')).toHaveCSS('opacity', '1')
  })

  test('a press while one is late is obeyed, and it shows when it comes', async ({ page, isMobile }) => {
    const letGo = await withhold(page, 'moth-parade.png')
    await page.goto('/about')
    await explore(page).click()
    await menu(page).getByRole('link', { name: 'Shadow puppets' }).click()
    await expect.poll(() => motions(page)).toBe(1)
    await press(page, centre(await boxOf(explore(page).locator('img'))), isMobile)
    await expect(menu(page)).toBeVisible()
    await settled(page)
    letGo()
    await expect(piece(page, 'puppets-moth').locator('img').first()).toHaveJSProperty('complete', true)
    expect(await moving(page)).toBe(0)
  })

  test('the Board stays up until the main picture of a Project has come', async ({ page }) => {
    await withholdMain(page, 300)
    await open(page, '/puppets')
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect.poll(() => motions(page)).toBe(1)
    await settled(page)
    const [arrivedAt, begunAt] = await times(page, 'arrivedAt', 'begunAt')
    expect(begunAt).toBeGreaterThanOrEqual(arrivedAt!)
  })

  test('but not for long', async ({ page }) => {
    const letGo = await withholdMain(page)
    await open(page, '/puppets')
    await page.getByRole('link', { name: 'A garden at night' }).click()
    await expect.poll(async () => (await times(page, 'begunAt'))[0]).toBeDefined()
    const [madeAt, begunAt] = await times(page, 'madeAt', 'begunAt')
    expect(begunAt! - madeAt!).toBeGreaterThan(1100)
    await letGo()
    await settled(page)
  })

  test('a pressed picture waits, solid, for the first picture of its Project', async ({ page }) => {
    const letGo = await withholdMain(page)
    await open(page, '/puppets')
    const link = page.getByRole('link', { name: 'A garden at night' })
    await link.scrollIntoViewIfNeeded()
    const item = await boxOf(piece(page, 'puppets-garden'))
    await link.click()
    const copy = leavingPicture(page, 'puppets/night')
    await expect(leaving(page)).not.toHaveCount(0)
    // Everything else has finished, and it is still there, where it was pressed.
    await page.waitForTimeout(3000)
    await expect(copy).toHaveCSS('opacity', '1')
    await expectBox(copy, item)

    await letGo()
    await settled(page)
  })
})

test('the keyboard and the screen reader are told the same as without the motion', async ({ page }) => {
  const told = async () => ({
    page: await page.locator('body').ariaSnapshot(),
    focus: await page.evaluate(() => {
      const element = document.activeElement!
      return `${element.tagName} ${element.getAttribute('aria-label') ?? element.textContent}`
    }),
    next: await page.keyboard.press('Tab').then(() =>
      page.evaluate(() => {
        const element = document.activeElement!
        return `${element.tagName} ${element.getAttribute('aria-label') ?? element.innerHTML}`
      }),
    ),
  })
  async function change() {
    await open(page, '/puppets')
    await page.getByRole('link', { name: 'A garden at night' }).press('Enter')
    await expect(heading(page)).toHaveText("Night's Garden")
  }

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await change()
  const without = await told()

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await change()
  await settled(page)
  await change()
  const after = await told()
  expect(after).toEqual(without)

  await open(page, '/puppets')
  await hold(page)
  await page.getByRole('link', { name: 'A garden at night' }).press('Enter')
  await expect(leaving(page).first()).toBeAttached()
  expect(await told()).toEqual(without)
})
