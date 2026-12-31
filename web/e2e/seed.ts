// Gives the tests a fresh local database and bucket holding the test site, and
// saves its published copy. Runs before the tests' site is built (package.json)
// and again before it is served (playwright.config.ts).
import { readFileSync, readdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { extname, join, resolve } from 'node:path'
import { readD1Migrations } from '@cloudflare/vitest-plugin'
import type * as MiniflareModule from 'miniflare'
import { COPY_FILES, fetchCopy } from '../build/copy-file.ts'
import { insertRows } from '../build/draft-rows.ts'
import { onBinding } from '../src/server/database.ts'
import { remove } from '../src/server/removal.ts'
import { saveCopy } from '../src/server/save-copy.ts'
import { draft } from '../test-site/draft.ts'
import { fixedPages } from '../test-site/fixed-pages.ts'
import { TEST_STATE } from './settings.ts'

const web = resolve(import.meta.dirname, '..')
const media = join(web, 'test-site/media')
const types: Record<string, string> = { '.png': 'image/png', '.mp4': 'video/mp4' }

// Miniflare is what simulates the bucket. Borrow the Vite plugin's own copy, so
// the files are written by the same version that reads them.
const fromVitePlugin = createRequire(import.meta.resolve('@cloudflare/vite-plugin'))
const { Miniflare, convertV4MiniflareOptions } = fromVitePlugin('miniflare') as typeof MiniflareModule

const state = join(web, TEST_STATE)
rmSync(state, { recursive: true, force: true })

const miniflare = new Miniflare({
  ...convertV4MiniflareOptions({
    modules: true,
    script: 'export default {}',
    compatibilityDate: '2026-12-01',
    // The names cloudflare.config.ts gives the `test` mode.
    r2Buckets: { MEDIA: 'lizwood-test-media' },
    d1Databases: { DB: '00000000-0000-4000-8000-000000000000' },
  }),
  resourcePersistencePath: join(state, 'v3'),
})
try {
  const bucket = await miniflare.getR2Bucket('MEDIA')
  const names = readdirSync(media, { recursive: true, encoding: 'utf8' }).filter((name) => extname(name))
  for (const name of names) {
    const contentType = types[extname(name).toLowerCase()]
    if (!contentType) throw new Error(`No content type known for ${name}`)
    await bucket.put(name.replaceAll('\\', '/'), readFileSync(join(media, name)), { httpMetadata: { contentType } })
  }

  const run = onBinding(await miniflare.getD1Database('DB'))
  const migrations = await readD1Migrations(join(web, 'migrations'))
  for (const { queries } of migrations) await run(queries.map((sql) => ({ sql })))
  await run(insertRows(draft))
  const saved = await saveCopy(run, 'the tests', fixedPages.categories)
  if ('refused' in saved) throw new Error(saved.refused)
  const number = await fetchCopy(run, join(web, COPY_FILES.test))
  // Changes since that copy, for the Editor's page to show (e2e/editor.spec.ts).
  for (const id of ['home-moon', 'puppets-garden']) {
    await remove(run, { kind: 'piece', id, by: 'the tests', live: number })
  }
  console.log(`Seeded ${names.length} files, ${migrations.length} migration(s) and published copy ${number}.`)
} finally {
  await miniflare.dispose()
}
