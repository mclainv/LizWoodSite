import { env } from 'cloudflare:workers'
import { createServerFn } from '@tanstack/react-start'
import { editorOnly } from './editor-only'

/**
 * Scaffold check: writes one row to the database and reads the row count back.
 * Access is checked by editorOnly before the handler runs. Removed once
 * real Editor functions exist.
 */
export const writeAndReadBack = createServerFn({ method: 'POST' })
  .middleware([editorOnly])
  .handler(async ({ context }) => {
  const { editor } = context
  const writtenAt = new Date().toISOString()
  await env.DB.prepare('INSERT INTO scaffold_check (written_at, written_by) VALUES (?, ?)')
    .bind(writtenAt, editor.email)
    .run()
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM scaffold_check').first<{ n: number }>()
  return { email: editor.email, writtenAt, rows: count?.n ?? 0 }
})
