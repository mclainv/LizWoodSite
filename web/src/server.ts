import { env } from 'cloudflare:workers'
import handler, { createServerEntry } from '@tanstack/react-start/server-entry'

/** Sent by the prerender step (vite.config.ts) so its requests are rendered, not given the shell. Not exported: every export of a Worker entry must be a handler. */
const PRERENDER_HEADER = 'x-lizwood-prerender'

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
      request.headers.has(PRERENDER_HEADER)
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
  const key = decodeURIComponent(url.pathname.slice('/media/'.length))
  const object = await env.MEDIA.get(key)
  if (!object) return new Response('Not found', { status: 404 })
  const headers = new Headers()
  object.writeHttpMetadata(headers)
  headers.set('etag', object.httpEtag)
  headers.set('cache-control', 'public, max-age=3600')
  return new Response(request.method === 'HEAD' ? null : object.body, { headers })
}
