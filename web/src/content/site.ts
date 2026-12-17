// Scaffold content: enough to prove one page of each kind prerenders with its
// own head tags. The real content comes from D1 at build time in a later ticket.

export type Project = {
  slug: string
  title: string
  description: string
  /** Key of the Project's preview image in the media bucket. */
  image: string
}

export type Category = {
  slug: string
  title: string
  description: string
  image: string
  projects: Project[]
}

export const home = {
  title: 'Liz Wood',
  description: 'Art, music and production by Liz Wood, pinned to a corkboard.',
  image: 'projects/fineart/sun-queen/sun-queen.jpg',
}

export const categories: Category[] = [
  {
    slug: 'fineart',
    title: 'Fine art',
    description: 'Paintings, drawings and installations by Liz Wood.',
    image: 'projects/fineart/sun-queen/sun-queen.jpg',
    projects: [
      {
        slug: 'sun-queen',
        title: 'Sun Queen',
        description: 'Sun Queen, a painting by Liz Wood.',
        image: 'projects/fineart/sun-queen/sun-queen.jpg',
      },
    ],
  },
]

export function findCategory(slug: string): Category | undefined {
  return categories.find((c) => c.slug === slug)
}

export function findProject(category: string, project: string) {
  const c = findCategory(category)
  const p = c?.projects.find((x) => x.slug === project)
  return c && p ? { category: c, project: p } : undefined
}

/** Every public page, listed explicitly: link-following misses some slugs. */
export function publicPaths(): string[] {
  const paths = ['/']
  for (const c of categories) {
    paths.push(`/${c.slug}`)
    for (const p of c.projects) paths.push(`/${c.slug}/${p.slug}`)
  }
  return paths
}
