import { env } from 'cloudflare:workers'
import handler, { createServerEntry } from '@tanstack/react-start/server-entry'
import { isPreview } from './preview/address'
import { whoSent } from './server/access'
import { dailyJob } from './server/daily-job'
import { onBinding } from './server/database'
import { serveMedia } from './server/media'
import { liveNumber } from './server/publish'
import { takeFile } from './server/upload'

// Not exported: every export of a Worker entry must be a handler.
const PRERENDER_HEADER = 'x-lizwood-prerender'
/** A secret made fresh for each build (vite.config.ts). Only that build's prerender step can ask for a page to be rendered. */
declare const __PRERENDER_TOKEN__: string

// Visitor pages are prerendered static files, served before this Worker runs.
// What reaches here: server functions, media, the prerender step's own
// requests, and every other address, which gets the SPA shell and is drawn in
// the browser: the Editor, or the not-found page with a real 404. No page is
// rendered on the server for visitors.
const entry = createServerEntry({
  async fetch(request, opts) {
    const url = new URL(request.url)

    if (url.pathname.startsWith('/media/')) return serveMedia(request, env.MEDIA)
    if (url.pathname.startsWith('/edit/files/')) return uploadFrom(request)

    // In development every address gets its shell from Start, which has no route for the preview's. The Editor's is the same.
    if (import.meta.env.DEV && isPreview(url.pathname)) return handler.fetch(new Request(new URL('/edit', url), request), opts)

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
    const isEditor = url.pathname === '/edit' || url.pathname.startsWith('/edit/')
    return new Response(shell.body, { status: isEditor ? 200 : 404, headers: shell.headers })
  },
})

/**
 * A picture or a video from the Editor. Not a server function, because those read all they
 * are sent before they start. No other site can send one: a PUT needs its leave.
 */
async function uploadFrom(request: Request): Promise<Response> {
  try {
    await whoSent(request)
  } catch (reason) {
    return new Response(String(reason), { status: 403 })
  }
  return takeFile(request, { run: onBinding(env.DB), media: env.MEDIA })
}

export default {
  ...entry,
  // Once a day (cloudflare.config.ts).
  async scheduled({ scheduledTime }: ScheduledController) {
    await dailyJob({
      run: onBinding(env.DB),
      media: env.MEDIA,
      backups: env.BACKUPS,
      live: await liveNumber(env.ASSETS),
      now: new Date(scheduledTime),
    })
  },
}
