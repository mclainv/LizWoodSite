import type { Site } from './site.ts'

// Scaffold content: enough to prove one page of each kind prerenders with its
// own head tags. The real content comes from D1 at build time in a later ticket.
export const site: Site = {
  home: {
    title: 'Liz Wood',
    description: 'Art, music and production by Liz Wood, pinned to a corkboard.',
    image: 'projects/fineart/sun-queen/sun-queen.jpg',
  },
  about: {
    title: 'About',
    description: 'About the artist Liz Wood.',
    image: 'projects/fineart/sun-queen/sun-queen.jpg',
  },
  categories: [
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
  ],
}
