import type { Site } from '../src/content/site.ts'

// The test site: a small invented site for the tests, so they don't break when
// Liz edits hers. Three Boards (Home, About and one Category) and three
// Projects, with the awkward cases found in the real content.
export const site: Site = {
  home: {
    title: 'Liz Wood',
    description: 'The home Board of the test site.',
    image: 'home/cut-out-moon.png',
  },
  about: {
    title: 'About',
    description: 'The About Board of the test site.',
    image: 'about/polaroid.png',
  },
  categories: [
    {
      slug: 'puppets',
      title: 'Shadow puppets',
      description: 'Puppets & paper, from the test site.',
      image: 'puppets/moth-parade.png',
      projects: [
        {
          slug: 'moth-parade',
          title: 'Moth Parade',
          description: 'A Project with a video in its Gallery.',
          image: 'puppets/moth-parade.png',
        },
        {
          // An apostrophe in both addresses, and a file name with capitals:
          // media addresses are case-sensitive.
          slug: "night's-garden",
          title: "Night's Garden",
          description: 'A Project with an apostrophe in its address.',
          image: "puppets/night's-garden.PNG",
        },
        {
          slug: 'paper-boats',
          title: 'Paper Boats',
          description: 'A plain Project.',
          image: 'puppets/paper-boats.png',
        },
      ],
    },
  ],
}

/** Files in each Project's Gallery, in order. How Galleries are stored is not decided yet (#27). */
export const galleries: Record<string, string[]> = {
  'moth-parade': ['puppets/moth-parade.png', 'puppets/moth-parade.mp4'],
  "night's-garden": ["puppets/night's-garden.PNG"],
  'paper-boats': ['puppets/paper-boats.png'],
}
