// The site's own origin, fixed at build time (see vite.config.ts). Used only
// where an absolute address is required: link-preview tags.
declare const __SITE_URL__: string

export const siteUrl: string = __SITE_URL__

/** Path of a media file, for use on the page itself. Relative, so it works on any address the page is served from. */
export function mediaPath(key: string): string {
  return `/media/${key.split('/').map(encodeURIComponent).join('/')}`
}

/** Absolute address of a media file, for link previews only. */
export function mediaUrl(key: string): string {
  return `${siteUrl}${mediaPath(key)}`
}

export function pageHead(page: { title: string; description: string; image: string; path: string }) {
  const title = page.title === 'Liz Wood' ? page.title : `${page.title} · Liz Wood`
  return {
    meta: [
      { title },
      { name: 'description', content: page.description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: page.description },
      { property: 'og:image', content: mediaUrl(page.image) },
      { property: 'og:url', content: `${siteUrl}${page.path}` },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }
}
