import { expect, test, type Page } from '@playwright/test'
import { click, spot } from './desk.ts'
import { forged, signedIn } from './pass.ts'

// The Editor with its real server, down to the database. e2e/seed.ts leaves the
// Draft with two things removed since its one published copy.

async function openTheEditor(page: Page, headers: Record<string, string>, path = '/edit') {
  await page.setExtraHTTPHeaders(headers)
  await page.goto(path)
}

test('someone signed in sees the Editor', async ({ page }) => {
  await openTheEditor(page, await signedIn())
  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Glass Harbor' })).toBeVisible()
})

// The one test that changes the database, so it runs once, and leaves the Draft
// as the copy has it. Everything above holds whenever it runs.
test('changes are saved, a removal is restored, the rest published, and then discarded', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'changes the database the other projects read')
  await openTheEditor(page, await signedIn())
  const saved = () => page.waitForResponse((answer) => answer.request().method() === 'POST' && answer.ok())
  let answer = saved()
  await click(page, 'desktop', 420, 400)
  await page.keyboard.press('Shift+ArrowRight')
  await answer
  // Away and back again, before the removal has had its answer.
  answer = saved()
  await page.keyboard.press('Delete')
  await page.keyboard.press('Control+z')
  await answer
  await saved()
  await expect(page.getByLabel('Saving')).toHaveText('Saved to your Draft')
  await page.reload()
  await page.locator('[data-board]').first().waitFor()
  expect(await spot(page, 'desktop', 'home-moth')).toMatchObject({ x: 430, y: 400 })

  await page.getByRole('link', { name: 'Recently removed' }).click()
  answer = saved()
  await page.getByRole('button', { name: 'Put back A garden at night' }).click()
  await expect(page.getByText('A garden at night')).toHaveCount(0)
  await answer
  await page.reload()
  await expect(page.getByText('A paper moon')).toBeVisible()
  await expect(page.getByText('A garden at night')).toHaveCount(0)

  // A Project with nothing but a Gallery, which the publish leaves behind.
  await page.getByRole('link', { name: 'Projects and Galleries' }).click()
  await page.getByRole('button', { name: 'New Project' }).click()
  await page.keyboard.type('Tin Birds')
  await page.keyboard.press('Enter')
  const gallery = page.getByRole('region', { name: 'Gallery' })
  await gallery
    .getByLabel('Add pictures or MP4 video')
    .setInputFiles(['test-site/media/puppets/moth-parade.mp4', 'test-site/media/home/cut-out-moon.png'])
  await gallery.getByLabel('Describe it').nth(1).fill('A moon')
  answer = saved()
  await gallery.getByRole('button', { name: 'Move A moon', exact: true }).press('ArrowLeft')
  await answer
  await expect(page.getByLabel('Saving')).toHaveText('Saved to your Draft')
  await page.reload()
  await expect(gallery.getByRole('button', { name: /^Move/ })).toHaveCount(2)
  await expect(gallery.getByRole('button', { name: 'Move video 1', exact: true })).toHaveCount(0)
  await expect(gallery.getByRole('button', { name: 'Move video 2', exact: true })).toBeVisible()
  await expect(gallery.locator('video')).toHaveJSProperty('videoWidth', 64)

  await page.getByRole('button', { name: 'Publish' }).click()
  const sheet = page.getByRole('dialog')
  const title = sheet.getByRole('heading', { level: 2 })
  await expect(title).toHaveText('What will go live')
  await expect(sheet.getByRole('link', { name: 'Board' })).toHaveText(['Home Board1 moved in the computer view, 1 removed'])
  await expect(sheet.getByRole('region', { name: 'Staying in your Draft' }).getByRole('link')).toHaveText([/^Glass Harbor/, /^Tin Birds/])
  await sheet.getByRole('button', { name: 'Publish changes' }).click()
  // No build starts here.
  await expect(title).toHaveText('Saved, but not live yet')

  await sheet.getByRole('button', { name: 'Discard changes instead…' }).click()
  await expect(sheet.getByText('Glass Harbor and Tin Birds aren’t finished, so they stay in your Draft.')).toBeVisible()
  await sheet.getByRole('button', { name: 'Discard changes', exact: true }).click()
  await expect(title).toHaveText('Nothing to publish')
})

for (const [who, headers] of [
  ['someone not signed in', async () => ({})],
  ['someone whose sign-in has expired', () => signedIn({ expires: '-1m' })],
  ['someone with a forged pass', forged],
] as const) {
  test(`${who} is shown nothing`, async ({ page }) => {
    const answer = page.waitForResponse((response) => response.url().includes('/_serverFn/'))
    await openTheEditor(page, await headers())
    expect((await answer).status()).toBe(403)
    await expect(page.getByRole('alert')).toContainText('Forbidden')
    await expect(page.getByLabel('Saving')).toHaveCount(0)
  })

  test(`${who} can upload nothing`, async ({ request }) => {
    const answer = await request.put('/edit/files/0b7c2f0e-3f55-4c57-9d0a-5d6f8a3c1e42?name=a.png&width=1&height=1', {
      headers: { ...(await headers()), 'content-type': 'image/png' },
      data: Buffer.from('a picture'),
    })
    expect(answer.status()).toBe(403)
  })
}
