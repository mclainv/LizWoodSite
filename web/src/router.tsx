import { createRouter } from '@tanstack/react-router'
import { published, type Source } from './content/site'
import { inPreview, isPreview } from './preview/address'
import { routeTree } from './routeTree.gen'

const routerFor = (source: Source, rewrite?: typeof inPreview) =>
  createRouter({ routeTree, scrollRestoration: true, context: { source }, rewrite })

/** For the public site and the Editor, or in the preview for the same pages showing the Draft. */
export async function getRouter() {
  if (import.meta.env.SSR || !isPreview(window.location.pathname)) return routerFor(published)
  try {
    // Fetched only here: visitors have no use for it.
    const { draftSource } = await import('./preview/draft-source')
    return routerFor(await draftSource(), inPreview)
  } catch {
    // The Editor needs the same Draft, and says what is wrong.
    window.location.replace('/edit')
    return new Promise<never>(() => {})
  }
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof routerFor>
  }
}
