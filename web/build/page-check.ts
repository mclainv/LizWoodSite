import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'
import type { PublicPage } from '../src/content/site.ts'

/**
 * Compares built pages with the content they were built from: each page must
 * exist and carry its own title and link-preview tags, and a preview picture
 * that is part of the code must exist too. Returns what is wrong, one line per
 * problem.
 */
export function checkPages(
  pages: PublicPage[],
  siteUrl: string,
  read: (path: string) => string | undefined,
  hasFile: (path: string) => boolean,
): string[] {
  return pages.flatMap((page) => {
    const html = read(page.path)
    if (html === undefined) return [`${page.path}: the page was not built`]

    const problems: string[] = []
    const expectTag = (tag: string, found: string | undefined, fits: (value: string) => boolean, wanted: string) => {
      if (found === undefined) problems.push(`${page.path}: ${tag} is missing`)
      else if (!fits(found)) problems.push(`${page.path}: ${tag} is "${found}", expected ${wanted}`)
    }
    const title = [(value: string) => value.includes(page.title), `it to contain "${page.title}"`] as const
    const description = [(value: string) => value === page.description, `"${page.description}"`] as const

    expectTag('title', textOf(html, /<title>([^<]*)<\/title>/), ...title)
    expectTag('description', meta(html, 'name', 'description'), ...description)
    expectTag('og:title', meta(html, 'property', 'og:title'), ...title)
    expectTag('og:description', meta(html, 'property', 'og:description'), ...description)
    expectTag('og:url', meta(html, 'property', 'og:url'), (v) => v === siteUrl + page.path, siteUrl + page.path)
    expectTag('og:image', meta(html, 'property', 'og:image'), (v) => v === siteUrl + page.image, siteUrl + page.image)
    // Pictures under /media/ are in the bucket, out of a build's sight.
    if (!page.image.startsWith('/media/') && !hasFile(page.image)) problems.push(`${page.path}: there is no picture at ${page.image}`)
    return problems
  })
}

/** Fails the build, any build, when a public page is missing or lacks its own tags. */
export function pageCheck(options: { pages: PublicPage[]; siteUrl: string }): Plugin {
  return {
    name: 'lizwood:page-check',
    apply: 'build',
    // Must come after TanStack Start in the plugin list: both run last, in
    // list order, and the pages are written by TanStack Start's own last step.
    enforce: 'post',
    buildApp: {
      order: 'post',
      async handler(builder) {
        const client = builder.environments.client
        if (!client) throw new Error('Page check: the build has no client output to look in.')
        const folder = resolve(builder.config.root, client.config.build.outDir)
        const read = (path: string) => {
          const file = join(folder, path, 'index.html')
          return existsSync(file) ? readFileSync(file, 'utf8') : undefined
        }
        const problems = checkPages(options.pages, options.siteUrl, read, (path) => existsSync(join(folder, path)))
        if (problems.length > 0) throw new Error(`Page check failed:\n- ${problems.join('\n- ')}`)
        builder.config.logger.info(`Page check: all ${options.pages.length} pages have their own title and preview tags.`)
      },
    },
  }
}

function meta(html: string, key: 'name' | 'property', value: string): string | undefined {
  return textOf(html, new RegExp(`<meta ${key}="${value}" content="([^"]*)"`))
}

function textOf(html: string, pattern: RegExp): string | undefined {
  const escapes: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'" }
  return pattern.exec(html)?.[1]?.replace(/&(?:amp|lt|gt|quot|#x27);/g, (found) => escapes[found] ?? found)
}
