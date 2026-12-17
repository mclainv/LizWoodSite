import { env } from 'cloudflare:workers'
import handler, { createServerEntry } from '@tanstack/react-start/server-entry'

// Not exported: every export of a Worker entry must be a handler.
const PRERENDER_HEADER = 'x-lizwood-prerender'
/** A secret made fresh for each build (vite.config.ts). Only that build's prerender step can ask for a page to be rendered. */
declare const __PRERENDER_TOKEN__: string

// Visitor pages are prerendered static files, served before this Worker runs.
// What reaches here: server functions, media, the prerender step's own
// requests, and every other address (the Editor, unknown paths), which gets
// the SPA shell with status 200 and is drawn in the browser. No page is
// rendered on the server for visitors.
export default createServerEntry({
  async fetch(request, opts) {
    const url = new URL(request.url)

    if (url.pathname.startsWith('/media/')) return serveMedia(url, request)

    if (
      import.meta.env.DEV ||
      url.pathname.startsWith('/_serverFn/') ||
      request.headers.get(PRERENDER_HEADER) === __PRERENDER_TOKEN__
    ) {
      return handler.fetch(request, opts)
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405 })
    }
    const shell = await env.ASSETS.fetch(new URL('/_shell', url))
    return new Response(shell.body, { status: 200, headers: shell.headers })
  },
})

async function serveMedia(url: URL, request: Request): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405 })
  }
  let key: string
  try {
    key = decodeURIComponent(url.pathname.slice('/media/'.length))
  } catch {
    return new Response('Bad request', { status: 400 })
  }

  // Range requests let phones seek and stream video; conditional requests let
  // browsers revalidate without downloading again.
  const object = await env.MEDIA.get(key, { range: request.headers, onlyIf: request.headers })
  if (!object) return new Response('Not found', { status: 404 })

  const headers = new Headers()
  object.writeHttpMetadata(headers)
  headers.set('etag', object.httpEtag)
  headers.set('cache-control', 'public, max-age=3600')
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
