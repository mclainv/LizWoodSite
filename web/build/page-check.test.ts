import { expect, test } from 'vitest'
import { checkPages } from './page-check.ts'

const garden = {
  path: "/puppets/night's-garden",
  title: "Night's Garden",
  description: 'Moths & lanterns.',
  image: '/media/puppets/night.png',
}
// Written out by hand, the way React writes it, so the check is not compared with itself.
const gardenHtml = `<!DOCTYPE html><html lang="en"><head>
  <title>Night&#x27;s Garden · Liz Wood</title>
  <meta name="description" content="Moths &amp; lanterns."/>
  <meta property="og:title" content="Night&#x27;s Garden · Liz Wood"/>
  <meta property="og:description" content="Moths &amp; lanterns."/>
  <meta property="og:image" content="https://site.example/media/puppets/night.png"/>
  <meta property="og:url" content="https://site.example/puppets/night&#x27;s-garden"/>
</head><body><h1>Night&#x27;s Garden</h1></body></html>`

const check = (html: string | undefined) => checkPages([garden], 'https://site.example', () => html, () => false)

test('a page with its own title and preview tags passes', () => {
  expect(check(gardenHtml)).toEqual([])
})

test('a page that was never written is reported by its address', () => {
  expect(check(undefined)).toEqual(["/puppets/night's-garden: the page was not built"])
})

test.each([
  ['another page’s title', /<title>.*<\/title>/, '<title>Liz Wood</title>', 'title'],
  ['no title', /<title>.*<\/title>/, '', 'title'],
  ['no preview title', /<meta property="og:title".*>/, '', 'og:title'],
  ['another page’s description', 'content="Moths &amp; lanterns."/>', 'content="Boats."/>', 'description'],
  ['another page’s address', 'garden"/>', 'boats"/>', 'og:url'],
  ['no preview picture', /<meta property="og:image".*>/, '', 'og:image'],
  ['a preview picture without the site’s address', 'https://site.example/media', '/media', 'og:image'],
])('a page with %s is reported', (_, from, to, tag) => {
  const problems = check(gardenHtml.replace(from, to))
  expect(problems).toHaveLength(1)
  expect(problems[0]).toMatch(new RegExp(`^/puppets/night's-garden: ${tag} `))
})

test('a preview picture that belongs to the code has to be there', () => {
  const home = { ...garden, image: '/previews/garden.jpg' }
  const html = gardenHtml.replace('/media/puppets/night.png', '/previews/garden.jpg')
  const checkHome = (files: string[]) => checkPages([home], 'https://site.example', () => html, (path) => files.includes(path))
  expect(checkHome(['/previews/garden.jpg'])).toEqual([])
  expect(checkHome([])).toEqual(["/puppets/night's-garden: there is no picture at /previews/garden.jpg"])
})
