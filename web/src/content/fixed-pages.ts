import type { FixedPages } from './site.ts'

// Home, About and the Categories. Only the developer changes these, so they are
// here and not in the database. Their pictures are in public/.
export const fixedPages: FixedPages = {
  home: {
    title: 'Liz Wood',
    description: 'Art, music and production by Liz Wood, pinned to a corkboard.',
    image: '/previews/home.jpg',
  },
  about: {
    title: 'About',
    description: 'About the artist Liz Wood.',
    image: '/previews/about.jpg',
    titlePicture: { src: '/titles/about.webp', width: 500, height: 206 },
  },
  // In the order of the menu.
  categories: [
    {
      slug: 'production',
      title: 'Production',
      description: 'Shoots styled, directed and produced by Liz Wood.',
      image: '/previews/production.jpg',
      titlePicture: { src: '/titles/production.webp', width: 600, height: 178 },
      menuPicture: { src: '/titles/menu/production.webp', width: 700, height: 308 },
    },
    {
      slug: 'concepts',
      title: 'Concept development',
      description: 'Concepts and mood boards by Liz Wood.',
      image: '/previews/concepts.jpg',
      titlePicture: { src: '/titles/concepts.webp', width: 600, height: 161 },
      menuPicture: { src: '/titles/menu/concepts.webp', width: 700, height: 326 },
    },
    {
      slug: 'fineart',
      title: 'Fine art',
      description: 'Paintings, drawings and installations by Liz Wood.',
      image: '/previews/fineart.jpg',
      titlePicture: { src: '/titles/fineart.webp', width: 600, height: 172 },
      menuPicture: { src: '/titles/menu/fineart.webp', width: 573, height: 505 },
    },
    {
      slug: 'music',
      title: 'Music',
      description: 'Merch, posters and styling for bands by Liz Wood.',
      image: '/previews/music.jpg',
      titlePicture: { src: '/titles/music.webp', width: 597, height: 237 },
      menuPicture: { src: '/titles/menu/music.webp', width: 700, height: 350 },
    },
  ],
}
