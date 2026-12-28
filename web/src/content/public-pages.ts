import type { Page, PublicPage, Site } from './site.ts'

/** Every public page, listed explicitly: link-following misses some slugs. */
export function publicPages(site: Pick<Site, 'home' | 'about' | 'categories'>): PublicPage[] {
  const page = (path: string, { title, description, image }: Page) => ({ path, title, description, image })
  return [
    page('/', site.home),
    page('/about', site.about),
    ...site.categories.flatMap((c) => [
      page(`/${c.slug}`, c),
      ...c.projects.map((p) => page(`/${c.slug}/${p.slug}`, p)),
    ]),
  ]
}
