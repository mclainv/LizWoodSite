// Gives the tests' build a fresh local database and bucket, holding the test
// site's media. Runs before the site is served (playwright.config.ts).
import { readFileSync, readdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { extname, join, resolve } from 'node:path'
import { readD1Migrations } from '@cloudflare/vitest-plugin'
import type * as MiniflareModule from 'miniflare'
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

  const database = await miniflare.getD1Database('DB')
  const migrations = await readD1Migrations(join(web, 'migrations'))
  for (const { queries } of migrations) await database.batch(queries.map((query) => database.prepare(query)))
  console.log(`Seeded ${names.length} files and ${migrations.length} migration(s).`)
} finally {
  await miniflare.dispose()
}
