import { bindings, defineConfig } from 'cf/config'

// Prerendered pages are static files, served before the Worker runs. Anything
// that matches no file reaches the Worker (see src/server.ts).
// D1 migrations live in ./migrations, the default.

const ACCESS_TEAM_DOMAIN = 'https://lizwood.cloudflareaccess.com'

export default defineConfig((ctx) => {
  // Previews never touch production data: they get their own database and bucket.
  const data = ctx.isPreview
    ? {
        DB: bindings.d1({ name: 'lizwood-preview', id: '9c68bc08-0744-4ecf-a936-64904e89a34d' }),
        MEDIA: bindings.r2({ name: 'lizwood-preview-media' }),
        // Audience tag of the Access application "lizwood Editor (previews)",
        // which guards /edit and /_serverFn on *.preview.lizwood.world.
        ACCESS_AUD: bindings.text('62162149668d7496240839b59a169e96f0aadd582b2d2da2455dbb685ce30a40'),
      }
    : {
        DB: bindings.d1({ name: 'lizwood', id: 'b0f5eb34-23e8-4d98-82a4-265e8f140047' }),
        MEDIA: bindings.r2({ name: 'lizwood-media' }),
        // Set at cutover, once Access guards the Editor on lizwood.world.
        ACCESS_AUD: bindings.text(''),
      }

  return {
    worker: {
      name: 'lizwood',
      compatibilityDate: '2026-12-01',
      compatibilityFlags: ['nodejs_compat'],
      entrypoint: './src/server.ts',
      observability: { enabled: true },
      // Previews are served at <branch>.preview.lizwood.world, where Access
      // guards only the Editor and server functions, as it will in production.
      // Production gets lizwood.world at cutover; until then it has no address.
      domains: [{ hostname: 'preview.lizwood.world', production: false, previews: true }],
      workersDev: false,
      previewUrls: false,
      // Pages live at /fineart, not /fineart/: serve fineart/index.html there without a redirect.
      assets: { notFoundHandling: 'none', htmlHandling: 'drop-trailing-slash' },
      env: {
        ...data,
        ACCESS_TEAM_DOMAIN: bindings.text(ACCESS_TEAM_DOMAIN),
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
