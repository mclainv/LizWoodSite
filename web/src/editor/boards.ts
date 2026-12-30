import logo from '../assets/logo.webp'
import { about, categories, type TitlePicture } from '../content/site.ts'

/** The Boards in the order Liz sees them, each with its lettering. Only the developer adds one. */
export const boards: { slug: string; title: string; picture: TitlePicture }[] = [
  { slug: 'home', title: 'Home', picture: { src: logo, width: 400, height: 282 } },
  ...categories.map(({ slug, title, titlePicture }) => ({ slug, title, picture: titlePicture })),
  { slug: 'about', title: about.title, picture: about.titlePicture },
]

export { categories }
