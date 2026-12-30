import { LARGEST_PICTURE, NOT_A_PICTURE, PICTURES, TOO_LARGE } from '../editor/accepted.ts'
import type { Refused } from './change-draft.ts'
import type { RunBatch } from './database.ts'
import { columnsOf } from './draft-tables.ts'

export type Uploaded = { file: { id: string; file: string; kind: 'image'; width: number; height: number } }

const COLUMNS = columnsOf('media').join(', ')
const answer = (what: Uploaded | Refused) => Response.json(what, { headers: { 'cache-control': 'no-store' } })

/**
 * Takes PUT /edit/files/<id>?name&width&height&visible, with a picture as its
 * body, which goes to the bucket unread. The browser makes the id, so that
 * sending it again is harmless, and measures the picture. Whoever calls this
 * has checked who is asking.
 */
export async function takePicture(request: Request, { run, media }: { run: RunBatch; media: R2Bucket }): Promise<Response> {
  if (request.method !== 'PUT') return new Response('Method not allowed', { status: 405 })
  const type = request.headers.get('content-type') ?? ''
  const extension = Object.hasOwn(PICTURES, type) ? PICTURES[type] : undefined
  if (!extension) return answer({ refused: NOT_A_PICTURE })
  const length = Number(request.headers.get('content-length'))
  if (length > LARGEST_PICTURE) return answer({ refused: TOO_LARGE })

  const { pathname, searchParams } = new URL(request.url)
  const id = pathname.slice(pathname.lastIndexOf('/') + 1)
  const [width, height] = [Number(searchParams.get('width')), Number(searchParams.get('height'))]
  const visible = searchParams.get('visible')
  const good = /^[0-9a-f-]{36}$/.test(id) && isSize(width) && isSize(height) && (visible === null || isMap(visible))
  if (!good || !(length > 0) || !request.body) return new Response('Bad request', { status: 400 })

  // The row goes first. Without its file nothing uses it, and the daily job
  // clears it out, where a file without a row would never be found.
  const [, [row] = []] = await run([
    {
      sql: 'INSERT INTO media (id, file, kind, width, height, visible) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (id) DO NOTHING',
      params: [id, `${tidy(searchParams.get('name') ?? '')}-${id}.${extension}`, 'image', width, height, visible],
    },
    { sql: `SELECT ${COLUMNS} FROM media WHERE id = ?1`, params: [id] },
  ])
  const file = row as Uploaded['file']
  try {
    // Not over one that is there already.
    await media.put(file.file, request.body, { httpMetadata: { contentType: type }, onlyIf: { etagDoesNotMatch: '*' } })
  } catch (reason) {
    await run([{ sql: 'DELETE FROM media WHERE id = ?1', params: [id] }])
    throw reason
  }
  return answer({ file })
}

const isSize = (value: number) => Number.isSafeInteger(value) && value > 0

/** The `visible` column of the media table: migrations/0003_visible.sql. */
function isMap(text: string): boolean {
  try {
    const { w, h, cells } = JSON.parse(text) as { w: number; h: number; cells: string }
    return isSize(w) && isSize(h) && w <= 64 && h <= 64 && atob(cells).length === Math.ceil((w * h) / 8)
  } catch {
    return false
  }
}

/** What Liz called the file, as part of an address. */
function tidy(name: string): string {
  const words = name.replace(/\.\w+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return words.slice(0, 60) || 'picture'
}
