// What the public site is made of, and how to find things in it. The content
// itself is the module `#site`: vite.config.ts points that at the scaffold's
// content, or at the test site for the tests' build.
import { site } from '#site'

/** What any public page needs: something to be titled, described and previewed by. */
export type Page = {
  title: string
  description: string
  /** Key of the page's preview image in the media bucket. */
  image: string
}

export type Project = Page & { slug: string }

export type Category = Page & { slug: string; projects: Project[] }

export type Site = { home: Page; about: Page; categories: Category[] }

export type PublicPage = Page & { path: string }

export const { home, about, categories } = site

export function findCategory(slug: string): Category | undefined {
  return categories.find((c) => c.slug === slug)
}

export function findProject(category: string, project: string) {
  const c = findCategory(category)
  const p = c?.projects.find((x) => x.slug === project)
  return c && p ? { category: c, project: p } : undefined
}
