---
status: accepted
---

# TanStack Start for the rebuild

The rebuild of lizwood.world uses TanStack Start on Vite, with every Board and Project page prerendered to its own HTML file. The research for this decision suggested React Router framework mode, because the current app already uses React Router and its code could be ported rather than rewritten. We chose TanStack Start anyway: the developer knows it or wants to learn it, and it gives per-page HTML for search and link previews. A throwaway spike on 2026-12-02 confirmed it can prerender all 27 public pages with their own title and preview tags and serve them as plain static files.

## Considered options

- **React Router framework mode, static prerender.** The smallest port and the research's suggestion. It provides the same per-page HTML. Rejected on developer preference, not on capability; it is the fallback if TanStack Start stops fitting.
- **Next.js static export.** Replaces the router and brings server and client concepts this site does not need.
- **Astro with React.** Suits content pages; each Board would be one large interactive island.
- **Vite with React Router as a single-page app.** No per-page HTML, so every shared link would preview the same.

## Consequences

- Every route and link from the old app is rewritten for TanStack Router. Routes are files under `src/routes`.
- The prerender list must be given explicitly, computed from the content data. Finding pages by following links missed a Project whose address contains an apostrophe.
- `spa.maskPath` must be set to a path no page uses. With the default, the shell silently replaces the home page in the build output.
- Editor routes are not prerendered. The host must answer any address that matches no file with `_shell.html` and status 200, so unknown addresses no longer return a hard 404.
- TanStack Start reached 1.0 in October 2026 and has already had one critical security fix in its server-function handling. Keep it patched.

The spike and its evidence are on the `spike/tanstack-start-prerender` branch, which is never merged.
