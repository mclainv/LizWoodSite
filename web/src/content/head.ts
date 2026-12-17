// Link previews need absolute addresses, so every media URL starts with the
// site's own origin, fixed at build time (see vite.config.ts).
declare const __SITE_URL__: string

export const siteUrl: string = __SITE_URL__

export function mediaUrl(key: string): string {
  return `${siteUrl}/media/${key.split('/').map(encodeURIComponent).join('/')}`
}

export function pageHead(page: { title: string; description: string; image: string; path: string }) {
  const title = page.title === 'Liz Wood' ? page.title : `${page.title} · Liz Wood`
  const image = mediaUrl(page.image)
  return {
    meta: [
      { title },
      { name: 'description', content: page.description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: page.description },
      { property: 'og:image', content: image },
      { property: 'og:url', content: `${siteUrl}${page.path}` },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }
}
