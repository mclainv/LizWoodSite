import { execSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { cloudflare } from '@cloudflare/vite-plugin'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { pageCheck } from './build/page-check.ts'
import { TEST_STATE } from './e2e/settings.ts'
import { publicPages } from './src/content/public-pages.ts'
import { site as scaffold } from './src/content/scaffold.ts'
import { site as testSite } from './test-site/site.ts'

const PRODUCTION_URL = 'https://lizwood.world'
const PREVIEW_DOMAIN = 'preview.lizwood.world'
const PRERENDER_HEADER = 'x-lizwood-prerender'

function currentBranch(): string | undefined {
  if (process.env.WORKERS_CI_BRANCH) return process.env.WORKERS_CI_BRANCH
  try {
    return execSync('git branch --show-current', { encoding: 'utf8' }).trim() || undefined
  } catch {
    return undefined
  }
}

/**
 * Cloudflare names a Preview after its branch. Its exact slug rules are not
 * published; this follows the usual hostname rules. SITE_URL overrides it.
 */
function previewSlug(branch: string): string {
  return branch
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63)
    .replace(/-+$/, '')
}

/**
 * The site's own origin, used only in link-preview tags. `cf previews deploy`
 * sets CLOUDFLARE_PREVIEW_BUILD, the same signal cloudflare.config.ts reads
 * as ctx.isPreview, so the address and the bindings always agree.
 */
function siteUrl(command: 'build' | 'serve'): string {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '')
  if (command === 'serve') return 'http://localhost:5173'
  if (process.env.CLOUDFLARE_PREVIEW_BUILD !== 'true') return PRODUCTION_URL
  const branch = currentBranch()
  if (!branch) {
    throw new Error('Preview build: cannot tell which branch this is, so cannot form its Preview URL. Set SITE_URL.')
  }
  return `https://${previewSlug(branch)}.${PREVIEW_DOMAIN}`
}

const isEditor = (path: string) => path === '/edit' || path.startsWith('/edit/')

export default defineConfig(({ command, mode }) => {
  // A development build compiles in the local bypass of the Access check.
  // Refuse to produce one, so it cannot be deployed by mistake.
  if (command === 'build' && process.env.NODE_ENV && process.env.NODE_ENV !== 'production') {
    throw new Error(`Refusing to build with NODE_ENV=${process.env.NODE_ENV}. Unset it or set it to "production".`)
  }

  // Fresh for every build: only this build's prerender step can ask the Worker
  // to render a page. Referenced only by server code, so it never reaches the
  // browser. Kept in process.env because Vite loads this config more than once
  // per build, and every load must agree.
  process.env.LIZWOOD_PRERENDER_TOKEN ??= randomBytes(24).toString('hex')
  const prerenderToken = process.env.LIZWOOD_PRERENDER_TOKEN
  const prerenderHeaders = { [PRERENDER_HEADER]: prerenderToken }

  // The tests' build shows the small test site instead of the real content.
  const content =
    mode === 'test' ? { site: testSite, file: './test-site/site.ts' } : { site: scaffold, file: './src/content/scaffold.ts' }
  const pages = publicPages(content.site)
  const origin = siteUrl(command)

  return {
    resolve: { alias: { '#site': fileURLToPath(new URL(content.file, import.meta.url)) } },
    define: {
      __SITE_URL__: JSON.stringify(origin),
      __PRERENDER_TOKEN__: JSON.stringify(prerenderToken),
    },
    plugins: [
      cloudflare({
        viteEnvironment: { name: 'ssr' },
        // The tests start from a fresh database and bucket each time (e2e/seed.ts).
        ...(mode === 'test' && { persistState: { path: TEST_STATE } }),
      }),
      tanstackStart({
        // The shell must not take the home page's place: mask it at a path no page uses.
        spa: {
          enabled: true,
          maskPath: '/__shell',
          prerender: { outputPath: '/_shell', headers: prerenderHeaders },
        },
        pages: pages.map(({ path }) => ({ path })),
        prerender: {
          enabled: true,
          crawlLinks: false,
          failOnError: true,
          headers: prerenderHeaders,
          filter: (page) => !isEditor(page.path),
        },
      }),
      viteReact(),
      pageCheck({ pages, siteUrl: origin }),
    ],
  }
})
