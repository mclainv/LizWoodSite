import { bindings, defineConfig, triggers } from 'cf/config'
import { databases, mediaBuckets } from './build/databases.ts'

// Prerendered pages are static files, served before the Worker runs. Anything
// that matches no file reaches the Worker (see src/server.ts).
// D1 migrations live in ./migrations, the default.

const ACCESS_TEAM_DOMAIN = 'https://lizwood.cloudflareaccess.com'

export default defineConfig((ctx) => {
  const target = deployment(ctx)

  return {
    worker: {
      name: target.name,
      compatibilityDate: '2026-12-01',
      compatibilityFlags: ['nodejs_compat'],
      entrypoint: './src/server.ts',
      observability: { enabled: true },
      domains: target.domains,
      // The daily job (src/server/daily-job.ts). Previews can't have one: Cloudflare refuses to deploy them.
      ...(!ctx.isPreview && { triggers: [triggers.scheduled({ schedule: '17 9 * * *' })] }),
      // Pictures in small sizes: /cdn-cgi/image/… (src/content/media-path.ts), from this site's own only.
      images: { urlTransformations: { enabled: true } },
      workersDev: false,
      previewUrls: false,
      // Pages live at /fineart, not /fineart/: serve fineart/index.html there without a redirect.
      assets: { notFoundHandling: 'none', htmlHandling: 'drop-trailing-slash' },
      env: {
        DB: target.DB,
        MEDIA: target.MEDIA,
        BACKUPS: target.BACKUPS,
        ACCESS_AUD: target.ACCESS_AUD,
        ACCESS_TEAM_DOMAIN: target.ACCESS_TEAM_DOMAIN,
        ASSETS: bindings.assets(),
        // TanStack Start only renders the SPA shell when this is set in
        // process.env, which it sets in Node but which never reaches the
        // workerd instance that prerenders. Its only runtime effect is that a
        // request carrying `X-TSS_SHELL: true` gets the empty shell, which is
        // harmless: visitors are given that shell anyway (src/server.ts).
        TSS_PRERENDERING: bindings.text('true'),
      },
    },
  }
})

/** Everything that differs between production, Previews and the tests. */
function deployment(ctx: { mode?: string; isPreview?: boolean }) {
  // The tests' own Worker, never deployed. It is the only one that trusts a
  // login pass the tests signed themselves, so it has a name that replaces
  // nothing, no address, and a database that doesn't exist. Its keys come from
  // e2e/access-server.ts, which only listens on the machine running the tests.
  if (ctx.mode === 'test') {
    if (ctx.isPreview) throw new Error('Refusing to configure a Preview in test mode: it would trust test logins.')
    return {
      name: 'lizwood-test',
      domains: [],
      DB: bindings.d1({ name: 'lizwood-test', id: '00000000-0000-4000-8000-000000000000' }),
      MEDIA: bindings.r2({ name: 'lizwood-test-media' }),
      BACKUPS: bindings.r2({ name: 'lizwood-test-backups' }),
      ACCESS_AUD: bindings.text('test-audience'),
      ACCESS_TEAM_DOMAIN: bindings.text('http://127.0.0.1:4599'),
    }
  }

  const shared = {
    name: 'lizwood',
    // Previews are served at <branch>.preview.lizwood.world, where Access
    // guards only the Editor and server functions, as it will in production.
    // Production gets lizwood.world at cutover; until then it has no address.
    domains: [{ hostname: 'preview.lizwood.world', production: false, previews: true }],
    ACCESS_TEAM_DOMAIN: bindings.text(ACCESS_TEAM_DOMAIN),
  }
  return ctx.isPreview
    ? {
        ...shared,
        DB: bindings.d1(databases.preview),
        MEDIA: bindings.r2({ name: mediaBuckets.preview }),
        BACKUPS: bindings.r2({ name: 'lizwood-preview-backups' }),
        // Audience tag of the Access application "lizwood Editor (previews)",
        // which guards /edit and /_serverFn on *.preview.lizwood.world.
        ACCESS_AUD: bindings.text('62162149668d7496240839b59a169e96f0aadd582b2d2da2455dbb685ce30a40'),
      }
    : {
        ...shared,
        DB: bindings.d1(databases.production),
        MEDIA: bindings.r2({ name: mediaBuckets.production }),
        // Never MEDIA: everything there is public.
        BACKUPS: bindings.r2({ name: 'lizwood-backups' }),
        // Set at cutover, once Access guards the Editor on lizwood.world.
        ACCESS_AUD: bindings.text(''),
      }
}
