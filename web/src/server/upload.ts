import type { CopyTables } from '../content/published-copy.ts'
import { LARGEST_PICTURE, LARGEST_VIDEO, NOT_A_PICTURE, PART, PICTURES, TOO_LARGE, VIDEO, VIDEO_TOO_LARGE } from '../editor/accepted.ts'
import type { Refused } from './change-draft.ts'
import type { RunBatch } from './database.ts'
import { columnsOf } from './draft-tables.ts'

export type Uploaded = { file: CopyTables['media'][number] }
/** A video that is on its way, and one part of it that has arrived. */
export type Begun = { upload: string }
export type Part = { etag: string }

type Stores = { run: RunBatch; media: R2Bucket }

const COLUMNS = columnsOf('media').join(', ')
const answer = (what: Uploaded | Begun | Part | Refused) => Response.json(what, { headers: { 'cache-control': 'no-store' } })
const badRequest = () => new Response('Bad request', { status: 400 })

/**
 * Takes a file from the Editor. The browser makes its id, so that sending it
 * again is harmless, and measures it. The bytes go to the bucket unread. Whoever
 * calls this has checked who is asking.
 *
 *     PUT /edit/files/<id>?name&width&height&visible   a picture
 *     PUT /edit/files/<id>?name&width&height           begins a video, with no body
 *     PUT /edit/files/<id>/<n>?upload                  its part n, from 1
 *     PUT /edit/files/<id>/done?upload                 the etags of its parts, in order
 *
 * A video goes in parts because Cloudflare takes no request over 100 MB.
 */
export async function takeFile(request: Request, stores: Stores): Promise<Response> {
  if (request.method !== 'PUT') return new Response('Method not allowed', { status: 405 })
  const { pathname, searchParams } = new URL(request.url)
  const [, id = '', step] = /^\/edit\/files\/([0-9a-f-]{36})(?:\/(\d+|done))?$/.exec(pathname) ?? []
  if (!id) return badRequest()
  if (step) {
    const upload = searchParams.get('upload')
    if (!upload) return badRequest()
    return step === 'done' ? finishVideo(request, { id, upload }, stores) : takePart(request, { id, upload, n: Number(step) }, stores)
  }

  const type = request.headers.get('content-type') ?? ''
  const isVideo = type === VIDEO
  const extension = isVideo ? 'mp4' : Object.hasOwn(PICTURES, type) ? PICTURES[type] : undefined
  if (!extension) return answer({ refused: NOT_A_PICTURE })
  const length = Number(request.headers.get('content-length'))
  if (length > LARGEST_PICTURE) return answer({ refused: TOO_LARGE })

  const [width, height] = [Number(searchParams.get('width')), Number(searchParams.get('height'))]
  const visible = searchParams.get('visible')
  if (!isSize(width) || !isSize(height) || (visible !== null && (isVideo || !isMap(visible)))) return badRequest()
  if (!isVideo && !(length > 0 && request.body)) return badRequest()

  // The row goes first. Without its file nothing uses it, and the daily job
  // clears it out, where a file without a row would never be found.
  const row = {
    id, file: `${tidy(searchParams.get('name') ?? '')}-${id}.${extension}`, kind: isVideo ? ('video' as const) : ('image' as const), width, height,
  }
  if (isVideo) return beginVideo(await storeRow(stores.run, row, null), stores)
  const file = await storeRow(stores.run, row, visible)
  try {
    // Not over one that is there already.
    await stores.media.put(file.file, request.body, { httpMetadata: { contentType: type }, onlyIf: { etagDoesNotMatch: '*' } })
  } catch (reason) {
    await stores.run([{ sql: 'DELETE FROM media WHERE id = ?1', params: [id] }])
    throw reason
  }
  return answer({ file })
}

/** Answers with the row as it is stored, which stays as it was if it was there already. */
async function storeRow(run: RunBatch, { id, file, kind, width, height }: Uploaded['file'], visible: string | null): Promise<Uploaded['file']> {
  const [, [row] = []] = await run([
    {
      sql: 'INSERT INTO media (id, file, kind, width, height, visible) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (id) DO NOTHING',
      params: [id, file, kind, width, height, visible],
    },
    rowOf(id),
  ])
  return row as Uploaded['file']
}
const rowOf = (id: string) => ({ sql: `SELECT ${COLUMNS} FROM media WHERE id = ?1`, params: [id] })

// Parts that are never finished are cleared out by the bucket itself, after a week.
async function beginVideo(file: Uploaded['file'], { media }: Stores): Promise<Response> {
  if (await media.head(file.file)) return answer({ file })
  const { uploadId } = await media.createMultipartUpload(file.file, { httpMetadata: { contentType: VIDEO } })
  return answer({ upload: uploadId })
}

async function takePart(request: Request, { id, upload, n }: { id: string; upload: string; n: number }, { run, media }: Stores): Promise<Response> {
  if (n > LARGEST_VIDEO / PART || Number(request.headers.get('content-length')) > PART) return answer({ refused: VIDEO_TOO_LARGE })
  const [[row] = []] = await run([rowOf(id)])
  if (!row || n < 1 || !request.body) return badRequest()
  const { etag } = await media.resumeMultipartUpload(String(row.file), upload).uploadPart(n, request.body)
  return answer({ etag })
}

async function finishVideo(request: Request, { id, upload }: { id: string; upload: string }, { run, media }: Stores): Promise<Response> {
  const etags: unknown = await request.json().catch(() => undefined)
  const [[row] = []] = await run([rowOf(id)])
  if (!row || !Array.isArray(etags) || etags.length === 0 || !etags.every((etag) => typeof etag === 'string')) return badRequest()
  const file = row as Uploaded['file']
  // There already, if only the answer was lost.
  if (!(await media.head(file.file))) {
    await media.resumeMultipartUpload(file.file, upload).complete(etags.map((etag: string, i) => ({ partNumber: i + 1, etag })))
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
