/** The preview is the public site at this address, showing the Draft (src/router.tsx). */
export const PREVIEW = '/edit/preview'

export const isPreview = (path: string) => path === PREVIEW || path.startsWith(`${PREVIEW}/`)

/**
 * For the router: takes the preview's address off what it reads, and puts it on
 * what it writes, so that every link of a page stays in the preview.
 */
export const inPreview = {
  input({ url }: { url: URL }) {
    if (isPreview(url.pathname)) url.pathname = url.pathname.slice(PREVIEW.length) || '/'
    return url
  },
  output({ url }: { url: URL }) {
    url.pathname = url.pathname === '/' ? PREVIEW : PREVIEW + url.pathname
    return url
  },
}
