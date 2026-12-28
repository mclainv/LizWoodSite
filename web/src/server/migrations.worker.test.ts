import { env } from 'cloudflare:workers'
import { expect, test } from 'vitest'

// Given by vitest.config.ts, for the tests only. Not run through the helper in
// `cloudflare:test`: importing that loads the whole app, which Vitest can't build.
const { MIGRATIONS } = env as unknown as { MIGRATIONS: { name: string; queries: string[] }[] }

test('the migrations run on an empty database', async () => {
  for (const { queries } of MIGRATIONS) await env.DB.batch(queries.map((query) => env.DB.prepare(query)))

  await env.DB.prepare('INSERT INTO scaffold_check (written_at, written_by) VALUES (?, ?)').bind('now', 'liz').run()
  expect(await env.DB.prepare('SELECT written_by FROM scaffold_check').first('written_by')).toBe('liz')
})
