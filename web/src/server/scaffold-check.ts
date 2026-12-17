import { env } from 'cloudflare:workers'
import { createServerFn } from '@tanstack/react-start'
import { requireAccess } from './access'

/**
 * Scaffold check: writes one row to the database and reads the row count back,
 * after confirming the request came through Access. Removed once real Editor
 * functions exist.
 */
export const writeAndReadBack = createServerFn({ method: 'POST' }).handler(async () => {
  const editor = await requireAccess()
  const writtenAt = new Date().toISOString()
  await env.DB.prepare('INSERT INTO scaffold_check (written_at, written_by) VALUES (?, ?)')
    .bind(writtenAt, editor.email)
    .run()
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM scaffold_check').first<{ n: number }>()
  return { email: editor.email, writtenAt, rows: count?.n ?? 0 }
})
