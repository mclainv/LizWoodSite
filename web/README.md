# web

The rebuild of lizwood.world: TanStack Start on Vite, deployed to Cloudflare Workers with the `cf` CLI. See `docs/adr/0001` and `docs/adr/0002`.

## Commands

Run everything with Bun from this folder.

| Command | What it does |
| --- | --- |
| `bun install` | Install dependencies |
| `bun run dev` | Local dev server (local D1 and R2 simulations; Access is skipped) |
| `bun run typecheck` | Generate Worker types, then type-check |
| `bun run build` | Type-check, build and prerender every public page |
| `bun run preview:deploy` | Build with Preview settings and deploy a Preview for the current branch |

`cf` needs Node 24. On the ARM laptop, put the ARM64 Node first: `export PATH="/c/Program Files/nodejs:$PATH"`.

## How requests are served

- **Visitor pages** (`/`, each Category Board, each Project page) are prerendered to static files and served before the Worker runs. The list comes from `publicPaths()` in `src/content/site.ts`.
- **Everything else** reaches the Worker (`src/server.ts`): server functions under `/_serverFn/`, media under `/media/` (from R2), and any other address, which gets the SPA shell (`_shell.html`) with status 200 and is drawn in the browser. This covers the Editor and the not-found page.
- **The Editor** (`/edit…`) and the server functions sit behind Cloudflare Access. Every server function also verifies the `Cf-Access-Jwt-Assertion` header, through the global `editorOnly` middleware (`src/start.ts`, `src/server/editor-only.ts`).
- **Prerendering** asks the Worker to render pages with a header carrying a secret made fresh for each build; without it, the Worker never renders a page.
- **Link-preview addresses** are absolute: `lizwood.world` for production builds, the branch's Preview URL for Preview builds (`CLOUDFLARE_PREVIEW_BUILD`). Set `SITE_URL` to override. Images on the page use relative paths.

## Data

`cloudflare.config.ts` gives production and Previews separate bindings: Previews use the `lizwood-preview` D1 database and the `lizwood-preview-media` bucket, never production's. Migrations are in `migrations/`.
