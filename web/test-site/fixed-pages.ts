import type { FixedPages } from '../src/content/site.ts'

// The test site: a small invented site for the tests, so they don't break when
// Liz edits hers. This is the part that is code on the real site.
export const fixedPages: FixedPages = {
  home: {
    title: 'Liz Wood',
    description: 'The home Board of the test site.',
    image: '/media/home/cut-out-moon.png',
  },
  about: {
    title: 'About',
    description: 'The About Board of the test site.',
    image: '/media/about/polaroid.png',
    titlePicture: { src: '/media/about/words-wide.png', width: 120, height: 40 },
  },
  categories: [
    {
      slug: 'puppets',
      title: 'Shadow puppets',
      description: 'Puppets & paper, from the test site.',
      image: '/media/puppets/moth-parade.png',
      titlePicture: { src: '/media/home/label-puppets.png', width: 80, height: 24 },
      menuPicture: { src: '/media/home/label-puppets.png', width: 80, height: 24 },
    },
  ],
}
