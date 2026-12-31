// What the public site is made of, and how to find things in it. The content is
// the newest published copy, fetched before the build (build/fetch-copy.ts) and
// handed to the pages by build/site-content.ts. Boards and Galleries are fetched
// one at a time, so a visitor downloads only the ones they open.
import { boards } from '#boards'
import { galleries } from '#galleries'
import { about, categories, home } from '#site'
import type { Board, Picture } from './board.ts'
import type { Entry, Gallery } from './gallery.ts'

/** What any public page needs: something to be titled, described and previewed by. */
export type Page = {
  title: string
  description: string
  /** Address on this site of the picture shown in link previews. */
  image: string
}

/**
 * `titlePicture` is its hand-lettered name, a file in the media bucket. Only an
 * Unfinished Project, seen in the preview, can be without: its name is typed there.
 */
export type Project = Page & { slug: string; titlePicture: Picture | null }

/** A Category as the code knows it. Only the developer changes these. */
export type FixedCategory = Page & {
  slug: string
  titlePicture: TitlePicture
  /** The lettering on the paper menu. */
  menuPicture: TitlePicture
}

export type Category = FixedCategory & { projects: Project[] }

/** Hand-lettered words: `src` is an address on this site. */
export type TitlePicture = Omit<Picture, 'file'> & { src: string }

/** The pages that are part of the code, not of what Liz publishes. */
export type FixedPages = { home: Page; about: Page & { titlePicture: TitlePicture }; categories: FixedCategory[] }

export type Forward = { from: string; to: string }

export type Site = Omit<FixedPages, 'categories'> & {
  categories: Category[]
  boards: Board[]
  galleries: Gallery[]
  /** Addresses Projects used to have. */
  forwards: Forward[]
}

export type PublicPage = Page & { path: string }

export { about, categories, home }

export function findCategory(slug: string): Category | undefined {
  return categories.find((c) => c.slug === slug)
}

export function findProject(category: string, project: string) {
  const c = findCategory(category)
  const p = c?.projects.find((x) => x.slug === project)
  return c && p ? { category: c, project: p } : undefined
}

/** The Board at an address: `/`, `/about` or a Category's. */
export async function loadBoard(path: string): Promise<Board> {
  const load = boards[path]
  if (!load) throw new Error(`There is no Board at ${path}`)
  return (await load()).default
}

/** The Gallery of the Project at an address. */
export async function loadGallery(path: string): Promise<Entry[]> {
  const load = galleries[path]
  if (!load) throw new Error(`There is no Gallery at ${path}`)
  return (await load()).default.entries
}
