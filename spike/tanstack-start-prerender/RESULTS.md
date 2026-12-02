# TanStack Start prerender spike: results

Throwaway proof. Everything below was run on Windows 11, Node v22.15.0, npm 11, Git Bash/PowerShell.
"Verified" means I ran it and saw the output quoted. "Inferred" is marked as such.

## Versions and setup

| Package | Version |
|---|---|
| `@tanstack/react-start` | 1.170.0 |
| `@tanstack/react-router` | 1.170.46 |
| `@tanstack/start-plugin-core` (transitive, does the prerendering) | 1.173.0 |
| `vite` | 8.4.1 |
| `react` / `react-dom` | 19.3.1 |
| `@vitejs/plugin-react` | 6.3.1 |
| `typescript` | 7.0.2 |

- Scaffold: none. I did not use a CLI. Followed the "build from scratch" docs page by hand:
  `npm init`-style `package.json`, then `npm i @tanstack/react-start @tanstack/react-router react react-dom`
  and `npm i -D vite @vitejs/plugin-react typescript @types/react @types/react-dom @types/node`. Install took about 23 s total.
- Build time: `npm run build` = 3.3 to 3.8 s end to end for 28 HTML files (client 0.6 s, ssr 0.3 s, prerender the rest).
- No deployment target, Nitro preset, or host plugin was needed or installed. Only `tanstackStart()` and `viteReact()`.
- Data: `scripts/gen-data.mjs` reads the real slugs from `lizwood-client/src/data/menuStructure.ts` (read-only) and writes
  `src/data/site.json` with invented titles/descriptions. That gives 4 categories (concepts, fineart, music, production; 3+7+6+5 = 21 projects)
  plus an `about` category I added by hand (it is in the brief, not in menuStructure.ts), so 5 categories and 21 projects.
  The brief said "about 25" projects; the checked-in file has 21.
- Not run: `vite dev` (the dev server was not needed for any of the four questions).

## Final config that works (`vite.config.ts`, excerpt)

```ts
const site = JSON.parse(readFileSync(new URL('./src/data/site.json', import.meta.url), 'utf8'))

const paths: string[] = ['/']
for (const [category, { projects }] of Object.entries(site.categories)) {
  paths.push(`/${category}`)
  for (const project of Object.keys(projects)) paths.push(`/${category}/${project}`)
}
const isEditor = (p: string) => /^\/([^/]+\/)?edit$/.test(p)

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    tanstackStart({
      spa: { enabled: true, maskPath: '/__shell' },      // see "surprises": default '/' breaks the home page
      pages: paths.map((path) => ({ path })),             // explicit, computed from site.json
      prerender: {
        enabled: true,
        crawlLinks: false,
        failOnError: true,
        filter: (page) => !isEditor(page.path),           // Editor routes are never prerendered
      },
    }),
    viteReact(),
  ],
})
```

The same `site.json` is imported by the route `loader`s (`src/data/site.ts`), so one file drives both the path list and the per-page head.
The experiments below were run by flipping env vars read in that config (`SPIKE_MODE`, `SPIKE_SPA`, `SPIKE_MASK`, `SPIKE_AUTO`, `SPIKE_FAIL`, `SPIKE_EXTRA`);
`scripts/run-matrix.ps1` runs one build and lists the HTML files emitted.

---

## Q1. Path-param routes prerendered from an explicit list, computed from data?

**Answer: YES (explicit list). `crawlLinks: true` alone: PARTLY (26 of 27 pages; the build fails on one slug).**

Explicit list, `crawlLinks: false`, no SPA (`SPIKE_MODE=explicit SPIKE_SPA=0`):

```
[explicit-nospa] exit=0 secs=3.4
[prerender] Prerendered 27 pages:
html files: 27     (/index.html, 5 category index.html, 21 project index.html)
```

Routes `/$category/` and `/$category/$project` were prerendered from concrete paths in `pages`, and the list is built in `vite.config.ts`
from `src/data/site.json` read with `readFileSync` (a plain `import` of the JSON would presumably also work; I did not test that).
Output is `dist/client/<category>/<project>/index.html`, e.g. `dist/client/production/cassidy's-dreamland/index.html` (the apostrophe survives as a directory name on NTFS).

Failure mode I checked: a listed path with no data behind it fails the build, which is good for a data-driven list.
```
SPIKE_EXTRA=/bogus/path  ->  exit=1   Error: Failed to fetch /bogus/path: Not Found
```
(the loader throws `notFound()`, the render returns 404, `failOnError: true` aborts the build).

`crawlLinks: true` alone (`SPIKE_MODE=crawl SPIKE_SPA=0`; `pages` empty; home links to all categories, categories link to their projects):

```
[crawl-nospa] exit=1
Error: Failed to fetch /production/cassidy&#x27;s-dreamland: Not Found
```
The crawler regex-extracts `href` values from the rendered HTML, and React escapes the apostrophe in the slug `cassidy's-dreamland` as `&#x27;`.
The crawler does not decode that, so it requests `/production/cassidy&#x27;s-dreamland`, gets a 404, and with `failOnError: true` the build fails.
With `failOnError: false` (`SPIKE_FAIL=0`) the build succeeds with 26 pages: `/`, all 5 categories, 20 of 21 projects; that project page is silently missing.
So crawling works for ordinary slugs (the 5 category pages and 20 projects were discovered from links alone), and breaks on any slug with a character that HTML-escapes.
`/edit` and `/<category>/edit` were linked from the pages and were not crawled (the `filter` blocked them: no "Crawling: /edit" lines).

Also checked: `autoStaticPathsDiscovery` (default true) picks up `/` (static route) on its own, but not the param routes, as documented.

Inferred (not tested): other slug characters that HTML-escape (`&`, `"`, `<`) would hit the same crawler problem.
Real slugs in `menuStructure.ts` containing `'` is exactly one: `cassidy's-dreamland`.

## Q2. Does each prerendered HTML file carry its own title / description / og tags?

**Answer: YES.** Values come from the route `loader` + `head`, and differ per page. Command and output (grep of the built files in `dist/client`):

```
== index.html
  <title>Liz Wood - Portfolio</title>
  <meta name="description" content="Home board: selected work by Liz Wood."/>
  <meta property="og:title" content="Liz Wood - Portfolio"
  <meta property="og:description" content="Home board: selected work by Liz Wood."
  <meta property="og:image" content="/images/home.png"
== music/index.html
  <title>Music | Liz Wood</title>
  <meta name="description" content="Board of music projects by Liz Wood."/>
  <meta property="og:title" content="Music | Liz Wood"
  <meta property="og:description" content="Board of music projects by Liz Wood."
  <meta property="og:image" content="/images/music/music.png"
== music/band-styling/index.html
  <title>Band Styling | Music | Liz Wood</title>
  <meta name="description" content="Invented description for band-styling in music."/>
  <meta property="og:title" content="Band Styling | Music | Liz Wood"
  <meta property="og:image" content="/images/music/band-styling.png"
== production/cassidy's-dreamland/index.html
  <title>Cassidy&#x27;S Dreamland | Production | Liz Wood</title>
  <meta property="og:image" content="/images/production/cassidy&#x27;s-dreamland.png"
```
(also verified for `concepts/`, `about/`; omitted lines are the matching description/og:description.)

- Exactly one `<title>` per page: the child route's `title` replaces the root's `ROOT DEFAULT TITLE` (no duplicates).
- The page body is also real prerendered content (`<h1>PROJECT PAGE: music/band-styling</h1>` is in the HTML), not an empty shell.
- Caveat: `og:image` is a root-relative path as I wrote it. Link-preview crawlers want an absolute URL, so the real site would need to emit absolute URLs (needs a site origin config). Not tested.
- The SPA shell file (`_shell.html`) has only the root default title and no description/og tags (see Q3), as expected.

## Q3. What serves a deliberately non-prerendered route, and what rewrite is needed?

**Answer: the SPA shell `dist/client/_shell.html`; the host needs a "404 falls back to `/_shell.html` with status 200" rewrite. SPA mode combines fine with prerendering the other routes, but only with a non-default `maskPath` (see surprises).**

- `/edit` and `/$category/edit` have `ssr: false` and are excluded from prerendering by the `filter` (and are not in `pages`).
  Verified: no `dist/client/edit/` or `dist/client/music/edit/` directory exists, even when I deliberately appended `/edit` to `pages` (`SPIKE_EXTRA=/edit`: 28 files, `Test-Path dist/client/edit` = False).
- With `spa: { enabled: true, maskPath: '/__shell' }` the build emits `dist/client/_shell.html` (1.8 KB) alongside the 27 prerendered pages (28 HTML files total, verified).
  It is the root document with no route content: `<title>ROOT DEFAULT TITLE</title>`, the module script for the client bundle, empty body.
- Rewrite needed on a static host: any request that does not match a file or `<dir>/index.html` should be served `/_shell.html` with HTTP 200 (a rewrite, not a redirect).
  I did not configure a real host (told not to deploy). I verified the behavior with `scripts/static-server.mjs --fallback`, which does exactly that:

```
port 4000 (no fallback)   /edit        -> 404
port 4001 (--fallback)    /edit        -> 200 text/html   <title>ROOT DEFAULT TITLE</title>
port 4001 (--fallback)    /music/edit  -> 200 text/html
port 4001 (--fallback)    /nope/nope/nope -> 200 text/html   (any unknown URL gets the shell; hosts' 404 semantics are lost for unknown URLs)
```
- Headless Chrome through the fallback (`chrome.exe --headless=new --virtual-time-budget=5000 --dump-dom http://localhost:4001/edit`):
```
/edit       <body data-hydrated="1">  <h1>EDITOR HOME (client rendered)</h1>
/music/edit <body data-hydrated="1">  <h1>EDITOR BOARD: music (client rendered)</h1>
```
  and without the fallback the same URL on port 4000 is the 404 text. So the Editor routes render client-side from the shell.
- Not tested: auth gating (nothing here is behind a login), and what the shell shows while a pending component loads.
  `pendingComponent` is set on the editor routes but I did not capture the pending state.
- Note: with the shell in place, a typo'd URL (`/musik`) is also answered by the shell, then the client router renders its not-found. No hard 404 for unknown URLs.
  Inferred, not tested in a browser: that final not-found rendering.

## Q4. Does the output work from a plain static file server, with no Node server?

**Answer: YES, verified.**

- Static output directory: `spike/tanstack-start-prerender/dist/client/` (HTML files + `assets/` with hashed JS).
- The build also emits `dist/server/server.js` (92 KB) plus `dist/server/assets/*`: the SSR/server bundle.
  It is not needed to serve the prerendered pages. Nothing in `dist/client` references it. (The prerender step itself runs it internally during the build.)
- No preset/target/host plugin was required to get this output. `vite build` with `tanstackStart()` and `prerender.enabled` is enough.
- Served with `scripts/static-server.mjs` (a ~35-line `node:http` file server I wrote; it only reads files from `dist/client`, with directory index resolution like most hosts; no TanStack code):

```
4000 /                                   -> 200 text/html
4000 /music                              -> 200
4000 /music/band-styling                 -> 200   <title>Band Styling | Music | Liz Wood</title>
4000 /production/cassidy's-dreamland     -> 200
4000 /production/cassidy%27s-dreamland   -> 200
4000 /edit                               -> 404   (no fallback configured)
```
- Hydration, headless Chrome `--dump-dom` against the plain static server (a `useEffect` in the root sets `body[data-hydrated]`, so it only appears if JS ran):
```
http://localhost:4000/music/band-styling
  <title>Band Styling | Music | Liz Wood</title>  <body data-hydrated="1">  <h1>PROJECT PAGE: music/band-styling</h1>
```
  So the prerendered page hydrates from a plain static server. (Same result through the fallback server, port 4001.)
- I did not use `npx serve`; the custom server was quicker and lets the rewrite be switched on and off. Other hosts' directory-index behavior
  (e.g. redirects from `/music` to `/music/`) is not tested. `autoSubfolderIndex` (default true) writes `music/index.html`, so hosts need to serve directory indexes.
- Both servers I started (ports 4000 and 4001) were stopped. No dev server was started.

---

## Surprises and things not in the docs

1. **SPA mode's default `maskPath: '/'` silently deletes the home page's own prerender.**
   The SPA shell is registered as a page with path `/`. If `pages` also contains `/` (it does when you list all routes explicitly), the plugin's de-duplication by path
   (`new Map(pages.map(p => [p.path, p]))` in `start-plugin-core/dist/esm/prerender.js`) lets the shell entry win.
   Result with the default mask: the log says `Prerendered 27 pages: - /`, but `dist/client/index.html` does not exist; `/` is served only by `_shell.html`.
   ```
   [explicit-spa] mask=(default '/')   html files: 27   /_shell.html, 5 categories, 21 projects   (no /index.html)
   [explicit-spa-mask] mask=/__shell   html files: 28   /index.html, /_shell.html, 5 categories, 21 projects
   ```
   Fix: `spa: { maskPath: '/__shell' }` (any path no page uses). Then `/` gets a real prerendered `index.html` and `_shell.html` is separate.
   The SPA docs say maskPath "mostly doesn't matter"; combined with a prerendered `/`, it does.
2. **SPA mode + `crawlLinks` without explicit pages crawls nothing.** `SPIKE_MODE=crawl`, SPA on, default mask: `Prerendered 1 pages`, only `_shell.html`
   (the shell replaces `/`, and the shell's own prerender options default to `crawlLinks: false`). With `maskPath: '/__shell'` it crawled 26 pages again
   (`/` came from `autoStaticPathsDiscovery`).
3. **Crawler vs apostrophe slug** (see Q1): build failure on `cassidy's-dreamland` because the crawler does not decode HTML entities. The explicit list avoids it.
4. `failOnError` defaults to true, so a failing crawl aborts the build; with false, missing pages are skipped with no summary of what was missed.
5. `pages` entries are plain `{ path }` objects here; I did not need `outputPath`. Default output is `<path>/index.html` (`autoSubfolderIndex`).
6. No build warnings in the final log. No Windows-specific problems (path with an apostrophe, long worktree path, and `chrome.exe` all worked).
7. `src/routeTree.gen.ts` is generated by `vite build` (no dev server needed) and is committed here.
8. Slug casing: my invented titles use a naive title-case, which produced "Cassidy'S Dreamland". That is my spike data, not a framework issue.

## What was NOT established

- Behavior on a real static host (Netlify etc.): only a local Node file server with a hand-written fallback rule.
- `vite dev` behavior, authentication, images, drag and drop (out of scope).
- Per-page `prerender: { enabled: false }` config (used the global `filter` instead; it worked, including against an explicit `pages` entry).
- Absolute `og:image` URLs, sitemap generation, `<base>`/basepath use.
