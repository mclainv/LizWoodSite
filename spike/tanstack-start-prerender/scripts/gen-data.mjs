// One-off generator: reads the real slugs from lizwood-client/src/data/menuStructure.ts
// (read-only) and writes src/data/site.json with invented titles/descriptions.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const src = resolve(here, '../../../lizwood-client/src/data/menuStructure.ts')
const text = readFileSync(src, 'utf8')
const start = text.indexOf('[', text.indexOf('= ['))
const end = text.lastIndexOf(']')
const menu = JSON.parse(text.slice(start, end + 1))

const titleCase = (slug) =>
  slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

const site = {
  home: {
    title: 'Liz Wood - Portfolio',
    description: 'Home board: selected work by Liz Wood.',
    image: '/images/home.png',
  },
  categories: {},
}

for (const cat of menu) {
  site.categories[cat.name] = {
    title: `${titleCase(cat.name)} | Liz Wood`,
    description: `Board of ${cat.name} projects by Liz Wood.`,
    image: `/images/${cat.name}/${cat.name}.png`,
    projects: {},
  }
  for (const p of cat.children) {
    site.categories[cat.name].projects[p.name] = {
      title: `${titleCase(p.name)} | ${titleCase(cat.name)} | Liz Wood`,
      description: `Invented description for ${p.name} in ${cat.name}.`,
      image: `/images/${cat.name}/${p.name}.png`,
    }
  }
}

// Not in menuStructure.ts, but named in the brief as a Category with no Projects.
site.categories.about = {
  title: 'About | Liz Wood',
  description: 'About Liz Wood.',
  image: '/images/about/about.png',
  projects: {},
}

mkdirSync(resolve(here, '../src/data'), { recursive: true })
writeFileSync(resolve(here, '../src/data/site.json'), JSON.stringify(site, null, 2) + '\n')
console.log(
  Object.keys(site.categories).length, 'categories,',
  Object.values(site.categories).reduce((n, c) => n + Object.keys(c.projects).length, 0), 'projects',
)
