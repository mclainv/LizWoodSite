import type { PublicPage } from './site.ts'

// The site's own origin, fixed at build time (see vite.config.ts). Used only
// where an absolute address is required: link-preview tags.
declare const __SITE_URL__: string

export const siteUrl: string = __SITE_URL__

export function pageHead(page: PublicPage) {
  const title = page.title === 'Liz Wood' ? page.title : `${page.title} · Liz Wood`
  return {
    meta: [
      { title },
      { name: 'description', content: page.description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: page.description },
      { property: 'og:image', content: `${siteUrl}${page.image}` },
      { property: 'og:url', content: `${siteUrl}${page.path}` },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }
}
