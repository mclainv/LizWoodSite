import { expect, test, type Page } from '@playwright/test'
import { forged, signedIn } from './pass.ts'

// The bare page for Publish, Discard and Recently removed. e2e/seed.ts leaves
// the Draft with two things removed since its one published copy.

async function openTheEditor(page: Page, headers: Record<string, string>) {
  await page.setExtraHTTPHeaders(headers)
  await page.goto('/edit')
}

test('someone signed in sees the Editor', async ({ page }) => {
  await openTheEditor(page, await signedIn())
  await expect(page.getByText('Signed in as liz@example.com.')).toBeVisible()
  await expect(page.getByText(/Glass Harbor is Unfinished/)).toBeVisible()
})

// The one test that changes the database, so it runs once, and leaves the Draft
// as the copy has it. Everything above holds whenever it runs.
test('a removal is restored, the rest published, and then discarded', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'changes the database the other projects read')
  await openTheEditor(page, await signedIn())
  const status = page.getByRole('status')
  const changes = page.getByRole('listitem').filter({ hasText: /^(Home|Shadow puppets): 1 removed$/ })
  await expect(changes).toHaveCount(2)

  await page.getByRole('listitem').filter({ hasText: 'A garden at night' }).getByRole('button', { name: 'Restore' }).click()
  await expect(changes).toHaveText(['Home: 1 removed'])

  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(status).toHaveText(/Copy 2 is saved\. No build starts here/)

  await page.getByRole('button', { name: 'Discard changes…' }).click()
  await expect(page.getByText('The copy that did not go live is withdrawn.')).toBeVisible()
  await page.getByRole('button', { name: 'Yes, discard' }).click()
  await expect(status).toHaveText('Live: the site is up to date with copy 1.')
  await expect(page.getByText('Nothing: the Draft matches the live site.')).toBeVisible()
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
    await expect(page.getByText('Signed in as')).toHaveCount(0)
  })
}
