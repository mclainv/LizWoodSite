import type { Plugin } from 'vite'
import type { Forward, Site } from '../src/content/site.ts'

/**
 * Hands the published site to the pages as the modules `#site`, `#boards` and
 * `#galleries` (src/content/site-modules.d.ts), and adds two files to the build: the
 * forwards, and the number of the copy it was built from, which is how the
 * Editor can tell what is live.
 */
export function siteContent(site: Site, copyNumber: number): Plugin {
  const { home, about, categories, boards, galleries } = site
  const data = (value: unknown) => `JSON.parse(${JSON.stringify(JSON.stringify(value))})`
  /** A module for each, and one that says how to load them by address. */
  const oneByOne = (name: 'boards' | 'galleries', parts: { path: string }[]) => {
    const loaders = parts.map(({ path }, i) => `${JSON.stringify(path)}: () => import('#${name}/${i}')`)
    return [
      [`#${name}`, `export const ${name} = {${loaders.join(',')}}`] as const,
      ...parts.map((part, i) => [`#${name}/${i}`, `export default ${data(part)}`] as const),
    ]
  }
  const modules = new Map([
    ['#site', `export const { home, about, categories } = ${data({ home, about, categories })}`],
    ...oneByOne('boards', boards),
    ...oneByOne('galleries', galleries),
  ])
  // Vite takes everything after a # for part of an address, so its own names have none.
  const PREFIX = '\0lizwood:'
  return {
    name: 'lizwood:site-content',
    enforce: 'pre',
    resolveId: (id) => (modules.has(id) ? PREFIX + id.slice(1) : undefined),
    load: (id) => (id.startsWith(PREFIX) ? modules.get(`#${id.slice(PREFIX.length)}`) : undefined),
    generateBundle() {
      if (this.environment.name !== 'client') return
      this.emitFile({ type: 'asset', fileName: '_redirects', source: redirectRules(site.forwards) })
      this.emitFile({ type: 'asset', fileName: 'published.json', source: JSON.stringify({ number: copyNumber }) })
    },
  }
}

/**
 * Cloudflare compares an address exactly as the browser sent it, so an
 * apostrophe needs its encoded form too, and each form one with a slash at the
 * end. Temporary, because browsers remember permanent ones: a Project moved
 * back to its old address would send them in circles.
 */
export function redirectRules(forwards: Forward[]): string {
  const rules = forwards.flatMap(({ from, to }) => {
    const forms = new Set([from, from.replaceAll("'", '%27')])
    return [...forms].flatMap((form) => [`${form} ${to} 302`, `${form}/ ${to} 302`])
  })
  return rules.map((rule) => `${rule}\n`).join('')
}
