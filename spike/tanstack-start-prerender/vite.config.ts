import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'

type Site = {
  categories: Record<string, { projects: Record<string, unknown> }>
}

// The concrete path list is computed from the same JSON the route loaders import.
const site: Site = JSON.parse(
  readFileSync(new URL('./src/data/site.json', import.meta.url), 'utf8'),
)

const paths: string[] = ['/']
for (const [category, { projects }] of Object.entries(site.categories)) {
  paths.push(`/${category}`)
  for (const project of Object.keys(projects)) {
    paths.push(`/${category}/${project}`)
  }
}

// SPIKE_EXTRA=/bogus/path appends a path with no data behind it (failure-mode test).
if (process.env.SPIKE_EXTRA) paths.push(process.env.SPIKE_EXTRA)

// SPIKE_MODE selects the experiment:
//   explicit (default) : crawlLinks off, pages[] computed from site.json
//   crawl              : crawlLinks on, no pages[]
const mode = process.env.SPIKE_MODE ?? 'explicit'
const isEditor = (p: string) => /^\/([^/]+\/)?edit$/.test(p)

export default defineConfig({
  server: { port: 3000 },
  resolve: { tsconfigPaths: true },
  plugins: [
    tanstackStart({
      spa: {
        enabled: process.env.SPIKE_SPA !== '0',
        // Default maskPath is '/', which collides with the home page entry in pages[]:
        // the shell replaces '/' and no index.html is written. Use a path no page uses.
        // (SPIKE_MASK=/ reproduces the collision.)
        maskPath: process.env.SPIKE_MASK ?? '/__shell',
      },
      pages: mode === 'explicit' ? paths.map((path) => ({ path })) : [],
      prerender: {
        enabled: true,
        crawlLinks: mode === 'crawl',
        autoStaticPathsDiscovery: process.env.SPIKE_AUTO !== '0',
        failOnError: process.env.SPIKE_FAIL !== '0',
        // Editor routes must never be prerendered, even if linked or discovered.
        filter: (page) => !isEditor(page.path),
      },
    }),
    viteReact(),
  ],
})
