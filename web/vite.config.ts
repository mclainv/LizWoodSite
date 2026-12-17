import { cloudflare } from '@cloudflare/vite-plugin'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { publicPaths } from './src/content/site'

const PRERENDER_HEADER = 'x-lizwood-prerender'

/**
 * The site's own origin, for absolute media and page URLs in link previews.
 * Set SITE_URL to override. On Cloudflare's build machine a branch build
 * derives its Preview URL from the branch name.
 */
function siteUrl(): string {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '')
  const branch = process.env.WORKERS_CI_BRANCH
  const subdomain = process.env.WORKERS_SUBDOMAIN ?? 'board-adapt'
  if (branch && branch !== 'main') {
    const name = branch.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
    return `https://${name}-lizwood.${subdomain}.workers.dev`
  }
  if (branch === 'main') return 'https://lizwood.world'
  return 'http://localhost:5173'
}

const isEditor = (path: string) => path === '/edit' || path.startsWith('/edit/')

export default defineConfig({
  define: { __SITE_URL__: JSON.stringify(siteUrl()) },
  plugins: [
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tanstackStart({
      // The shell must not take the home page's place: mask it at a path no page uses.
      spa: {
        enabled: true,
        maskPath: '/__shell',
        prerender: { outputPath: '/_shell', headers: { [PRERENDER_HEADER]: '1' } },
      },
      pages: publicPaths().map((path) => ({ path })),
      prerender: {
        enabled: true,
        crawlLinks: false,
        failOnError: true,
        headers: { [PRERENDER_HEADER]: '1' },
        filter: (page) => !isEditor(page.path),
      },
    }),
    viteReact(),
  ],
})
