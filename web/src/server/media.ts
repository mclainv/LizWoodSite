const PREFIX = /^(?:\/cdn-cgi\/image\/[^/]+)?\/media\//

/**
 * Whether an address is that of a media file. Cloudflare sees to those that ask
 * for a small size (`sized`) before the Worker does. Where there is no
 * Cloudflare in front, as in the tests, they get the original.
 */
export const isMedia = (pathname: string) => PREFIX.test(pathname)

/** Serves /media/<key> from the media bucket. */
export async function serveMedia(request: Request, media: R2Bucket): Promise<Response> {
  const url = new URL(request.url)
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405 })
  }
  let key: string
  try {
    key = decodeURIComponent(url.pathname.replace(PREFIX, ''))
  } catch {
    return new Response('Bad request', { status: 400 })
  }

  // Range requests let phones seek and stream video; conditional requests let
  // browsers revalidate without downloading again.
  const object = await media.get(key, { range: request.headers, onlyIf: request.headers })
  if (!object) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } })

  const headers = new Headers()
  object.writeHttpMetadata(headers)
  headers.set('etag', object.httpEtag)
  // A file is never changed: a new picture gets a new address.
  headers.set('cache-control', 'public, max-age=31536000, immutable')
  headers.set('accept-ranges', 'bytes')
  // Media shares an origin with the Editor: never let an uploaded file run as a page.
  headers.set('x-content-type-options', 'nosniff')
  headers.set('content-security-policy', "default-src 'none'; sandbox")

  if (!('body' in object)) {
    // A precondition held back the body.
    const revalidating = request.headers.has('if-none-match') || request.headers.has('if-modified-since')
    return new Response(null, { status: revalidating ? 304 : 412, headers })
  }

  const range = request.headers.has('range') ? byteRange(object.range, object.size) : undefined
  if (range) {
    headers.set('content-range', `bytes ${range.offset}-${range.offset + range.length - 1}/${object.size}`)
    headers.set('content-length', String(range.length))
  } else {
    headers.set('content-length', String(object.size))
  }
  return new Response(request.method === 'HEAD' ? null : object.body, {
    status: range ? 206 : 200,
    headers,
  })
}

function byteRange(range: R2Range | undefined, size: number) {
  if (!range) return undefined
  // R2 returns every key of the range object, set or not: test values, not keys.
  if ('suffix' in range && range.suffix !== undefined) {
    const length = Math.min(range.suffix, size)
    return { offset: size - length, length }
  }
  const { offset = 0, length } = range as { offset?: number; length?: number }
  return { offset, length: length ?? size - offset }
}
