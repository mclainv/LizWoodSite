import { notFound } from '@tanstack/react-router'
import site from './site.json'

export type PageMeta = { title: string; description: string; image: string }

export const categories = Object.keys(site.categories)

export function getHome(): PageMeta {
  return site.home
}

export function getCategory(category: string) {
  const c = (site.categories as Record<string, any>)[category]
  if (!c) throw notFound()
  return {
    meta: { title: c.title, description: c.description, image: c.image } as PageMeta,
    projects: Object.keys(c.projects) as string[],
  }
}

export function getProject(category: string, project: string): PageMeta {
  const p = (site.categories as Record<string, any>)[category]?.projects?.[project]
  if (!p) throw notFound()
  return p
}

// Same shape for every page: <title>, description, og:title/description/image.
export function metaTags(m: PageMeta) {
  return [
    { title: m.title },
    { name: 'description', content: m.description },
    { property: 'og:title', content: m.title },
    { property: 'og:description', content: m.description },
    { property: 'og:image', content: m.image },
  ]
}
