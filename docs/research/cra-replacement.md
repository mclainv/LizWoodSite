# Replacing Create React App: options compared

Research for issue #4. Written 2026-12-02. All versions and dates were read from primary sources on that day; they will drift.

## Summary

- Create React App (CRA) is deprecated for new apps and has no active maintainers. The React team recommends a framework (Next.js, React Router, Expo) or, for unusual constraints, a build tool such as Vite, Parcel or Rsbuild.
- All five options below are actively maintained and usable with React 19 and TypeScript.
- The decision that matters is **how link previews and search visibility are produced**, not the bundler. A plain Vite single-page app ships an empty HTML shell for all 30 routes. The other four options can emit per-route HTML at build time.
- Separate from the framework choice: the six existing Netlify functions use the Lambda-compatibility format, and Netlify will stop accepting deploys that contain such functions on 2027-07-01. They need migrating whichever option is picked.
- Opinion (labelled again at the end): shortlist **React Router framework mode in static (`ssr: false` + `prerender`) mode**, with **Vite + React Router as a plain SPA** as the minimum-effort fallback. TanStack Start is a credible third if you want server functions and a typed router.

## What the site needs (from the ticket, plus a light read of the code)

- React 19 app, about 4,000 lines, mixed JS/JSX/TS/TSX, `react-router-dom` 7, SCSS and CSS. Interactive client-rendered Boards (drag and drop with `@dnd-kit`).
- About thirty routes. In `lizwood-client/src/index.js` they are three parameterised patterns (`:page`, `:category/:project`, plus `/edit` variants). The valid values come from build-time scripts (`prebuild` runs `scripts/generateMenuStructure.js` and `scripts/generateProjectImages.js`), so the full route list is knowable at build time.
- Six Netlify functions (CommonJS, `exports.handler`, Mongoose) read and write Board positions and project data at runtime.
- I only read `package.json`, `src/index.js`, `src/PageLoader.tsx`, `netlify.toml` and the head of one function. I have not audited components for browser-only code at render time; that matters for several options (see "Port effort").

## Background facts

| Fact | Source |
| --- | --- |
| CRA is deprecated for new apps: "Create React App currently has no active maintainers". It stays in maintenance mode and works with React 19. | https://react.dev/blog/2025/02/14/sunsetting-create-react-app |
| React's recommended frameworks are Next.js, React Router and Expo; Vite, Parcel or Rsbuild are suggested for "unusual constraints". | same |
| The last `react-scripts` release is 5.0.1 (2022-04-12); the repo was last pushed 2025-02-15. | https://registry.npmjs.org/react-scripts and https://github.com/facebook/create-react-app |
| Google renders JavaScript with headless Chromium after a queue, but says "server-side or pre-rendering is still a great idea" because "not all bots can run JavaScript". | https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics |
| TanStack's SPA-mode docs state crawlers, bots and link unfurlers may struggle with an app shell unless they execute JavaScript. | https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode |
| Facebook's crawler docs do not say whether it executes JavaScript; they only say Open Graph tags must sit within the first 1 MB. I could not find a first-party statement for other unfurlers, so treat "unfurlers do not run JS" as likely but unverified. | https://developers.facebook.com/docs/sharing/webmasters/crawler/ |
| Netlify's Lambda-compatibility mode (`exports.handler(event, context)`) is deprecated; from 2027-07-01 deploys containing such functions are not accepted. `@netlify/aws-lambda-compat` keeps the handler signature on the modern runtime. | https://docs.netlify.com/build/functions/lambda-compatibility/ |

---

## 1. Vite + React Router as a single-page app

**Status and version.** Vite 8.4.1 (npm latest, published 2026-12-02); Vite 8.0 shipped 2026-03-12 with Rolldown replacing esbuild and Rollup. Needs Node 20.19+ or 22.12+. `@vitejs/plugin-react` 6.3.1. React Router 8.5.3 (see section 2 for v8 changes). Active: the Vite repo was pushed to on 2026-12-02. Sources: https://registry.npmjs.org/vite, https://vite.dev/blog/announcing-vite8, https://registry.npmjs.org/@vitejs/plugin-react, https://github.com/vitejs/vite.

**Fit for an interactive Board.** Best of the five: it is the closest to what CRA does today. Everything renders in the browser, and there is no server-versus-client boundary to think about. React Router's declarative mode (what the site uses now) is documented as the choice for "coming from Create React App". Source: https://reactrouter.com/start/modes.

**Prerendering / link previews.** None built in. Vite's SSR guide calls its SSR API "low-level... meant for library and framework authors" and describes pre-rendering as something you build yourself. Every URL would serve the same `index.html`, so link previews would show the same title and image for every route, and non-JS crawlers see no content. Source: https://vite.dev/guide/ssr. Possible mitigations (a hand-written prerender script, a third-party plugin, or Netlify-side tricks) are not first-party and I did not evaluate them.

**Hosting.** Any static host. On Netlify: build `npm run build`, publish `dist`, plus the `/* -> /index.html 200` rewrite the site already has. The `@netlify/vite-plugin` (3.1.0) emulates functions, Blobs, Image CDN and redirects in `vite dev`. Source: https://docs.netlify.com/build/frameworks/framework-setup-guides/vite/. The six functions remain separate and still need the Lambda-compat migration.

**TypeScript.** `npm create vite@latest -- --template react-ts`. The page I read does not say whether Vite type-checks; I believe it only transpiles, so a separate `tsc --noEmit` script would be needed (unverified). Source: https://vite.dev/guide/.

**Port effort (my estimate): small.** Move `public/index.html` to the project root, replace `react-scripts` with Vite and `@vitejs/plugin-react`, rename `REACT_APP_*` env vars to `VITE_*`, swap the Jest config for Vitest if tests matter. Routes and components stay as they are. Neither CRA nor Vite requires converting JS to TS, so mixed files are fine.

## 2. React Router framework mode

**Status and version.** React Router 8.5.3 (2026-11-24); v8.0.0 was 2026-06-17. Active: repo pushed 2026-12-01. Sources: https://registry.npmjs.org/react-router, https://github.com/remix-run/react-router.

**v8 changes that touch this site.** Minimum Node 22.22.0 and React 19.2.7; packages are ESM-only; the `react-router-dom` package is removed (the site imports from it today, so imports change to `react-router`); the v7 future flags became always-on. I did not research how long v7 stays supported, so staying on v7 to defer these changes is an open question. Source: https://raw.githubusercontent.com/remix-run/react-router/main/packages/react-router/CHANGELOG.md (I read only the first ~100,000 of its 173,000 characters, enough for the 8.0.0 notes).

**What it is.** The third of React Router's three modes. It wraps data mode in a Vite plugin and adds typed route modules, code splitting and SPA, SSR or static rendering strategies. Routes are declared in a `routes.ts` config rather than JSX. Source: https://reactrouter.com/start/modes.

**Fit for an interactive Board.** Good. Board components stay ordinary client components. The one cost is that routes must be SSR-safe even in SPA mode, because the root route is rendered at build time to produce HTML: "You can't access `window` or other browser-only APIs during the initial render". Source: https://reactrouter.com/how-to/spa.

**Prerendering / link previews.** The strongest fit for this site without a server:

- `ssr: false` with `prerender` writes one `.html` and one `.data` file per listed path into `build/client`, for static hosting with no runtime server. With `ssr: false`, `loader` is allowed on any pre-rendered route. `prerender: true` skips dynamic paths like `/blog/:slug`, so you list them explicitly or use the async function form. Because the site already generates its menu structure at build time, that list can come from the same data.
- Without `prerender`, `ssr: false` is "SPA mode": only the root route is rendered into `index.html`.
- If only some paths are pre-rendered, an SPA fallback HTML (`__spa-fallback.html`) hydrates the rest and the host needs a rewrite for it.
- Limits: no `headers` or `action` exports with `ssr: false`; use `clientLoader` / `clientAction` for runtime data.

Source: https://reactrouter.com/how-to/pre-rendering and https://reactrouter.com/how-to/spa. Per-route titles and Open Graph tags come from route `meta` exports (I did not fetch the meta docs this session).

**Hosting.** Static output goes anywhere. Server-rendered output has first-party guides for Netlify, Vercel, Cloudflare Workers and Docker hosts. On Netlify the `@netlify/vite-plugin-react-router` plugin deploys SSR to Serverless Functions or Edge Functions; the Netlify page does not cover static or SPA mode (static is just the generic static-site case). Sources: https://reactrouter.com/start/framework/deploying, https://docs.netlify.com/build/frameworks/framework-setup-guides/react-router/.

**TypeScript.** First-class: typed `href`, typed route-module args and `loaderData` via generated `+types` files. Source: https://reactrouter.com/start/modes.

**Port effort (my estimate): medium.** Imports change anyway for v8. Then: convert the JSX route table to `routes.ts`, add a root route (`root.tsx`) that replaces `public/index.html`, make Board routes SSR-safe or guard browser-only code, and wire `prerender` to the generated route list. Data fetching can stay in components initially, calling the existing functions. Needs Node 22.22+ locally and on the host.

## 3. Next.js

**Status and version.** Next.js 16.5.0 (2026-12-02). 16.0 was 2025-10-21 (stable Turbopack, Cache Components, React 19.2). Very active, with a formal monthly security-release process; the blog lists scheduled security releases roughly monthly, the next announced for 2026-12-15. Sources: https://registry.npmjs.org/next, https://nextjs.org/blog.

**Fit for an interactive Board.** Fine but indirect. The App Router is built around Server Components; interactive pieces are `'use client'` components. The official CRA guide's first step is to mount the whole existing app as a client-only component under a catch-all route (`dynamic(() => import('../../App'), { ssr: false })`) with `output: 'export'`, which gives a working SPA with the old router intact. Source: https://nextjs.org/docs/app/guides/migrating/from-create-react-app.

**Prerendering / link previews.** Good if you adopt file-based routes. `output: 'export'` emits one HTML file per route, and `generateStaticParams` enumerates dynamic routes. The Metadata API handles titles and Open Graph. Static export does not support the default image loader, rewrites/redirects/headers, ISR, cookies or Server Actions. Sources: https://nextjs.org/docs/app/guides/static-exports, https://nextjs.org/docs/app/guides/single-page-applications. Note the catch-all migration shortcut above prerenders only `/`, so per-route previews need a real route conversion.

**Hosting.** Vercel is the reference host. Netlify supports Next 13.5+ through the OpenNext adapter: App Router, ISR, SSR, Server Actions, middleware (as Edge Functions) and `next/image` via Netlify Image CDN. Known gaps are listed on the Netlify page. Next 16.2 introduced a stable Adapter API for other platforms. Sources: https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/, https://nextjs.org/blog/nextjs-across-platforms. Vercel Hobby includes 100 GB Fast Data Transfer a month and 1,000,000 function invocations; I did not verify whether the Hobby plan restricts commercial use (the page I read did not say) so check the terms for a portfolio that sells work. Source: https://vercel.com/docs/plans/hobby.

**TypeScript.** First-class; sets itself up if `tsconfig.json` exists. Source: https://nextjs.org/docs/app/guides/migrating/from-create-react-app.

**Port effort (my estimate): medium to large.** React Router would be replaced by the App Router (`app/[page]/page.tsx`, `app/[category]/[project]/page.tsx`, layouts, `next/link`, `useParams` from `next/navigation`). The Netlify functions could become Route Handlers, but static export limits those to `GET` handlers resolved at build time, so a live save endpoint needs a real server or the functions kept as-is. Biggest framework surface and the heaviest concepts (server and client boundaries, caching) for a solo maintainer, most of which this site does not need.

## 4. Astro with React islands

**Status and version.** Astro 7.4.14 (2026-12-01); 7.0 shipped 2026-06-22 on Vite 8 with a Rust `.astro` compiler. `@astrojs/react` 7.1.9. Needs Node 22.23.4+. Very active. Sources: https://registry.npmjs.org/astro, https://astro.build/blog/astro-7/, https://registry.npmjs.org/@astrojs/react.

**Fit for an interactive Board.** The weakest fit of the five for this site's centre of gravity. Astro is content-first and multi-page with file-based routing; React components are islands. A Board would be one big island (`client:only="react"` skips server rendering entirely; `client:load` server-renders then hydrates). Astro's own CRA migration page says its "content-driven" model means "highly interactive apps, such as dashboards, may need advanced techniques", and that the simple route is to mount the whole app on one Astro page (which keeps react-router working but gives no per-route HTML). Astro components can import React components, not the reverse. Sources: https://docs.astro.build/en/guides/migrate-to-astro/from-create-react-app/, https://docs.astro.build/en/reference/directives-reference/, https://docs.astro.build/en/concepts/islands/.

**Prerendering / link previews.** Excellent: static HTML per page is the default, and the page shell, `<title>` and Open Graph tags are plain `.astro`. A Board island would still render its images on the client unless server-rendered with `client:load`.

**Hosting.** Static needs no config; the Netlify adapter adds on-demand rendering; a `netlify/functions` directory works unchanged. Astro 7 adds experimental CDN cache providers for Netlify, Vercel and Cloudflare. Sources: https://docs.astro.build/en/guides/deploy/netlify/, https://astro.build/blog/astro-7/.

**TypeScript.** Supported: extend `astro/tsconfigs/strict`, `jsx: react-jsx`. Source: https://docs.astro.build/en/guides/integrations-guide/react/.

**Port effort (my estimate): large for the intended design, small for a one-island shortcut.** Real per-route pages mean rewriting the router layer (about 30 routes become Astro pages or dynamic routes) and splitting shell from Board. The shortcut (whole app as one `client:only` island) is small but defeats the reason to choose Astro. Two things to plan for: Astro 7's compiler no longer silently fixes invalid HTML (only affects `.astro` files), and it needs a newer Node than Vite.

## 5. TanStack Start

**Status and version.** `@tanstack/react-start` 1.170.0 (2026-11-28). The "TanStack Start 1.0 is Stable" post is dated 2026-10-13; the docs open with "TanStack Start is stable". Built on TanStack Router and Vite (or Rsbuild); React Server Components are an experimental, opt-in integration. A critical reflected-XSS in server-function response handling (CVE-2026-102989) was fixed in `@tanstack/react-start` 1.168.60 and later; I could not determine from the advisory post whether static-only deployments are affected. Sources: https://tanstack.com/blog/tanstack-start-1-0, https://tanstack.com/start/latest/docs/framework/react/overview, https://tanstack.com/blog/tanstack-start-security-update-cve-2026-102989, https://registry.npmjs.org/@tanstack/react-start. Needs Vite 8+ and Node 22.12+ per the npm peer metadata.

**Fit for an interactive Board.** Good. Routes can be server-rendered, loaded on the server, or client-only per route, so a Board route can be client-only. Source: https://tanstack.com/blog/tanstack-start-1-0.

**Prerendering / link previews.** Two mechanisms. Static prerendering (`prerender` option) generates HTML per page; `crawlLinks` defaults to true so linked pages are found; routes with path params are only found if a crawled page links to them (the site's menu links would likely cover them, but test it). SPA mode prerenders only the root shell to `/_shell.html`, and the docs themselves warn of weaker SEO and unfurling. Sources: https://tanstack.com/start/latest/docs/framework/react/guide/static-prerendering, https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode.

**Hosting.** Netlify is an official partner (`@netlify/vite-plugin-tanstack-start`, 1.3.20), as are Cloudflare and Railway; Vercel works via Nitro; Node/Docker and Bun are documented. Source: https://tanstack.com/start/latest/docs/framework/react/guide/hosting.

**TypeScript.** The strongest of the five: end-to-end type safety across routes, search params and server functions. Source: https://tanstack.com/start/latest/docs/framework/react/overview.

**Port effort (my estimate): medium to large.** The router changes from React Router to TanStack Router (a different API with file-based or code-defined routes), so every `useParams`, `Link` and route definition changes. Server functions could eventually replace the six Netlify functions, but that is optional. I did not find an official react-router-to-Start migration guide (the likely URL returned 404). It is the youngest of the five (stable for about seven weeks).

---

## Cross-cutting notes

- **Hosting is not a constraint, but images are the cost driver.** The Board pages are image-heavy. Static hosting with a CDN is the cheapest shape for that. Netlify, Cloudflare and Vercel Hobby each have bandwidth or request caps that matter at scale: Cloudflare Workers Free allows 100,000 requests/day and static assets up to 25 MiB per file and 20,000 files per version (https://developers.cloudflare.com/workers/platform/limits/); Vercel Hobby includes 100 GB Fast Data Transfer a month (https://vercel.com/docs/plans/hobby). I did not retrieve Netlify's current free-tier numbers: the Netlify functions pages I read do not state them.
- **Functions migration is independent of the framework.** Whichever option you pick, convert the six handlers to the modern Netlify Functions API (or wrap with `@netlify/aws-lambda-compat`) before 2027-07-01 if you stay on Netlify, or port them to the new host's function model.
- **Node baseline differs.** Vite 8 needs 20.19+/22.12+; Astro 7 needs 22.23.4+; React Router 8 needs 22.22+; TanStack Start 1.170 needs 22.12+; Next 16.5 needs 20.9+ (npm `engines`). Setting Node 22.23.4 or newer everywhere satisfies all of them.
- **Admin Editor behind a login.** Not researched in depth. Every option can host it as a client-side route calling an authenticated function; frameworks with a server (React Router SSR, Next, Start) can additionally gate it server-side. Static-only options cannot, so auth would live in the functions.
- **Not evaluated:** Parcel, Rsbuild, Remix (now React Router), Gatsby, Vike. React's blog mentions Parcel and Rsbuild only as build-tool alternatives.

## Comparison

| | Vite + RR SPA | RR framework mode | Next.js | Astro + React | TanStack Start |
| --- | --- | --- | --- | --- | --- |
| Latest stable (2026-12-02) | Vite 8.4.1 | RR 8.5.3 | 16.5.0 | 7.4.14 | 1.170.0 (1.0 stable 2026-10-13) |
| Maintenance | Active | Active | Active, monthly security releases | Active | Active, youngest |
| Interactive client Board | Best | Good (SSR-safe code needed) | Fine, via client components | Weakest (one big island) | Good |
| Per-route HTML for link previews | No | Yes: static `prerender` | Yes: `output: 'export'` | Yes: default | Yes: `prerender`, params need links |
| Static-only hosting | Yes | Yes | Yes (limits) | Yes | Yes (prerender) |
| Netlify fit | Direct | Plugin for SSR; static generic | OpenNext adapter | Native / adapter | Official plugin |
| TypeScript | `react-ts` template, separate `tsc` | Typed route modules | First-class | Supported | Strongest |
| Router change from today | None (imports for v8) | Route table to `routes.ts` | RR replaced by App Router | RR replaced by Astro pages | RR replaced by TanStack Router |
| Port effort (my estimate) | Small | Medium | Medium to large | Large (or small shortcut) | Medium to large |

## Opinion (mine, not established fact)

I have not built a prototype of any of these. This is judgement from the sources above and a light read of the code.

1. **Shortlist: React Router framework mode, static (`ssr: false` + `prerender`).** It keeps the router API the site already uses, so the Boards are ported rather than rewritten. It produces per-route HTML for link previews and search with no server, so hosting stays free to move. The build-time route list can come from the existing generated menu structure. The price is making Board routes SSR-safe, the Node 22.22+ floor, and dropping `react-router-dom`.
2. **Fallback: Vite + React Router as a plain SPA.** If a first spike shows the Boards are hard to render at build time, or link previews turn out to matter less than shipping, this is the smallest move off CRA and leaves the door open to adopt React Router framework mode later, since both share the same router.
3. Why not the others. Next.js brings the most concepts and the monthly security-release cadence for features this site does not need. Astro's islands model fits content sites better than a drag-and-drop Board. TanStack Start is good and typed, but it means swapping routers and it is only weeks past 1.0; I would revisit it if you want server functions to replace the Netlify functions.

Before committing, a one-day spike worth doing: prerender the home Board and one project page in framework mode, and check whether the Board renders without touching `window` at build time.
