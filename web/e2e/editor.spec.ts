import { expect, test, type Page } from '@playwright/test'
import { forged, signedIn } from './pass.ts'

// The Editor's one call so far: write a row and read the count back.
async function callTheEditor(page: Page, headers: Record<string, string>) {
  await page.setExtraHTTPHeaders(headers)
  await page.goto('/edit')
  await page.getByRole('button', { name: 'Write and read back' }).click()
}

test('someone signed in can save', async ({ page }) => {
  await callTheEditor(page, await signedIn())
  await expect(page.getByText('Signed in as liz@example.com')).toBeVisible()
})

for (const [who, headers] of [
  ['someone not signed in', async () => ({})],
  ['someone whose sign-in has expired', () => signedIn({ expires: '-1m' })],
  ['someone with a forged pass', forged],
] as const) {
  test(`${who} cannot save`, async ({ page }) => {
    const answer = page.waitForResponse((response) => response.url().includes('/_serverFn/'))
    await callTheEditor(page, await headers())
    expect((await answer).status()).toBe(403)
    await expect(page.getByRole('alert')).toContainText('Forbidden')
    await expect(page.getByText('Signed in as')).toHaveCount(0)
  })
}
