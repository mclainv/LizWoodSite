# web

The rebuild of lizwood.world: TanStack Start on Vite, deployed to Cloudflare Workers with the `cf` CLI. See `docs/adr/0001` and `docs/adr/0002`.

## Commands

Run everything with Bun from this folder.

| Command | What it does |
| --- | --- |
| `bun install` | Install dependencies |
| `bun run dev` | Local dev server (local D1 and R2 simulations; Access is skipped) |
| `bun run typecheck` | Generate Worker types, then type-check |
| `bun run lint` | Lint, with rules that read the types |
| `bun run test` | Unit and Workers tests, in a few seconds |
| `bun run test:browser` | Build the tests' version of the site, then run the browser tests against it |
| `bun run build` | Type-check, build and prerender every public page |
| `bun run preview:deploy` | Build with Preview settings and deploy a Preview for the current branch |

`cf` needs Node 24. On the ARM laptop, put the ARM64 Node first: `export PATH="/c/Program Files/nodejs:$PATH"`.

## Tests

There are three kinds, told apart by file name:

| Files | Run in | For |
| --- | --- | --- |
| `*.test.ts`, next to the source | Node | Logic with no Cloudflare in it |
| `*.worker.test.ts`, next to the source | Cloudflare's local runtime, with a real local database and bucket | Server code |
| `e2e/*.spec.ts` | Chromium and WebKit, at a desktop and a phone size | Everything people see and touch |

- **One file or test:** `bunx vitest run src/server/media` or `bunx vitest run -t "a video"`. `bunx vitest` alone reruns as you edit.
- **Browsers, the first time:** `bunx playwright install chromium webkit`.
- **Browser tests again without rebuilding:** `bunx playwright test`, with `--project=chromium-phone` or a file name to narrow it. It tests the last `bun run build:test`, so rebuild after changing the site. Add `--ui` to watch.
- **Workers tests must not import `cloudflare:test`.** That loads the whole app, which Vitest can't build. Use `env` from `cloudflare:workers`.

**The test site** (`test-site/`) is a small invented site: three Boards and three Projects, with the awkward cases from the real content. The tests' build shows it instead of the real content (`#site`, set in `vite.config.ts`), and `e2e/seed.ts` puts its media in a fresh local bucket before each run.

**Logging in.** The `test` mode in `cloudflare.config.ts` is a separate Worker that trusts passes the tests sign themselves, with a key made fresh for each run (`e2e/access-server.ts`, `e2e/pass.ts`). The code that checks passes is the same in every build, and no other mode trusts that key.

**Touch.** `touch()` in `e2e/touch.ts` makes real swipes and holds, in Chromium only. WebKit covers layout and taps, so anything worked by touch also needs a check on a real iPhone.

**The page check** (`build/page-check.ts`) is part of every build, the live one included. The build fails if a public page is missing or lacks its own title and link-preview tags.

**On a pull request into `revamp`**, GitHub runs all of this (`.github/workflows/gate.yml`) and blocks merging until the job named `gate` passes. The repository owner can override it, and can still push small documentation commits directly.

## How requests are served

- **Visitor pages** (`/`, each Category Board, each Project page) are prerendered to static files and served before the Worker runs. The list comes from `publicPages()` in `src/content/public-pages.ts`.
- **Everything else** reaches the Worker (`src/server.ts`): server functions under `/_serverFn/`, media under `/media/` (from R2), and any other address, which gets the SPA shell (`_shell.html`) with status 200 and is drawn in the browser. This covers the Editor and the not-found page.
- **The Editor** (`/edit…`) and the server functions sit behind Cloudflare Access. Every server function also verifies the `Cf-Access-Jwt-Assertion` header, through the global `editorOnly` middleware (`src/start.ts`, `src/server/editor-only.ts`).
- **Prerendering** asks the Worker to render pages with a header carrying a secret made fresh for each build; without it, the Worker never renders a page.
- **Link-preview addresses** are absolute: `lizwood.world` for production builds, the branch's Preview URL for Preview builds (`CLOUDFLARE_PREVIEW_BUILD`). Set `SITE_URL` to override. Images on the page use relative paths.

## Data

`cloudflare.config.ts` gives production and Previews separate bindings: Previews use the `lizwood-preview` D1 database and the `lizwood-preview-media` bucket, never production's. Migrations are in `migrations/`.
