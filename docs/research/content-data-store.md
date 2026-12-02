# Options for storing layouts and content records

Research for issue #7. Researched 2026-12-02 from official docs and pricing pages. Free tiers and product status change often, so each fact carries its source link. Where a page did not state something, this file says "not stated" rather than filling the gap.

I ran no benchmarks. No provider below publishes a function-to-database latency figure for this workload, so latency is described by mechanism (what can be cached or baked in) and by the few numbers vendors do publish.

## Summary

- The data is tiny and read-mostly, so the best latency is a read that never reaches a database: bake the layout JSON into the build, or serve it from the CDN. Every option below can feed that pattern. They differ in the **write path**, **what happens when the free tier runs out**, and **backup/export**.
- **MongoDB Atlas free tier is still viable**: 0.5 GB, 100 ops/s, and it only pauses after 30 days with zero connections. Staying put costs no migration. The Atlas Data API is gone, so the only access route is a driver.
- **Netlify's own free plan is now credit-based with a hard limit**: when the 300 monthly credits run out, all projects are paused. Every production deploy costs 15 credits. This makes "commit JSON and rebuild on save" expensive on Netlify, and it shapes the Netlify Blobs and Netlify Database options too.
- **Firestore is the weakest fit**: per-document read metering, and Cloud Storage (media) and managed export both need a billing-enabled (Blaze) project.
- **Supabase pauses idle Free projects** after about 7 days of low activity, and Free projects cannot download backups.
- Providers that also cover login or media (for the companion decision) are flagged in the table and per section.

## What the code does today

- `lizwood-client/netlify/functions/getPositions.js` handles each page load: a `POST` with a `modelType`, a cached mongoose connection, then two `find({})` calls on `<Board>Draggables` and `<Board>Fixeds`.
- `savePositions.js` runs `bulkWrite` `$set`-ing `defaultPosition` per item. It contains no authentication check that I could see, so the admin write path is open to anyone who can POST. That is relevant to the login decision, not to storage.
- Menus and galleries come from `scripts/generateMenuStructure.js` and `generateProjectImages.js` at build time. The repo therefore already uses the "bake at build" pattern for part of the data.

A Board's layout is always read whole. That maps naturally to one JSON document per Board, rather than two collections.

## Cross-cutting facts

**Caching function responses at the Netlify CDN.** Function responses are not cached by default, but setting `Netlify-CDN-Cache-Control` (with `stale-while-revalidate`, `durable`, and cache tags) caches them, and `purgeCache` can invalidate on demand, e.g. after the admin saves. Purges are limited to twice per tag every 5 seconds. The page states no free-plan restrictions. Source: [Netlify caching overview](https://docs.netlify.com/build/caching/caching-overview/). With that, a database behind a function is hit only on a cache miss or after a purge. This applies to every database option below.

**Netlify Free plan credits.** The Free plan gives 300 credits per month with a hard limit and no auto-recharge, unused credits do not roll over, and a production deploy costs 15 credits (web requests cost 2 credits per 10,000, web bandwidth 20 credits per GB, function compute 10 credits per GB-hour). Source: [Credit-based pricing plans](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/). When credits are exhausted, all web projects are paused and visitors see "Site not available". Source: [How credits work](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/). I did not establish whether the existing site is on this plan or a legacy one.

## Options

### 1. Stay on MongoDB Atlas (free tier)

- **Free tier**: 0.5 GB storage, 500 connections, 100 operations/s, 10 GB in and 10 GB out per rolling 7 days, one free cluster per project. Over the throughput or transfer limit Atlas throttles rather than rejecting. Source: [Atlas Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/).
- **Idle pausing**: "Atlas automatically pauses Free clusters after 30 days of inactivity where there are zero connections." A site with any traffic or admin use will not hit this; the resume is available at any time. Same source.
- **Driver and Data API**: The Atlas Data API (a plain-HTTPS access route that avoided drivers) is marked end of life and "no longer actively supported"; MongoDB recommends a driver instead ([Data API page](https://www.mongodb.com/docs/atlas/app-services/data-api.md), [deprecation page](https://www.mongodb.com/docs/atlas/app-services/data-api/data-api-deprecation/)). I could not retrieve an official end date from those pages. So the choices are mongoose (today) or the official `mongodb` driver directly ([driver example](https://www.mongodb.com/docs/atlas/app-services/data-api.md)). I found no published latency comparison between the two.
- **Latency/cold start**: Not stated by MongoDB for M0. Today each cold function must open a TCP connection to Atlas before reading (see `getPositions.js`); warm invocations reuse it. The free cluster does not sleep, so there is no database wake-up, only the function's connection setup.
- **Bake at build / edge cache**: Possible by querying at build time or CDN-caching the function (see cross-cutting section). Nothing Atlas-specific.
- **Write path**: Existing `savePositions.js` through a function; unchanged.
- **Backup/export**: "Free cluster backups are only available as a private preview feature" (daily snapshot, up to four). `mongodump`/`mongorestore` work, with some flags unsupported. Atlas advises exporting a copy yourself. Source: [Atlas Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/). Practically: a scheduled `mongodump` is the backup.
- **Login/media**: Neither. App Services Authentication is no longer available ([App Services deprecation](https://mongodb.com/docs/atlas/app-services/deprecation)).
- **Fit**: No migration and plenty of headroom. Weaknesses are a second vendor outside the host, driver connection overhead in serverless, and no managed backup on the free tier.

### 2. Netlify Blobs

- **What it is**: a key-value/object store reachable from functions, edge functions and the CLI. Objects up to 5 GB, keys up to 600 bytes, metadata up to 2 KB. `setJSON`, `get`, `list`, and conditional writes (`onlyIfNew`, `onlyIfMatch` with ETag) exist. Source: [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/).
- **Free tier/pricing**: The credit-plan page lists Blobs on Free (labelled Beta there) but gives no per-operation or per-GB rate ([credit pricing](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/)); the Blobs page carries no beta label and no pricing, and "How credits work" does not name Blobs as a meter ([how credits work](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/)). **Cost and status are unclear from the docs**; the function compute and bandwidth that touch Blobs do draw credits.
- **Latency/consistency**: Data is held in one region and cached at the edge; the default is eventual consistency, where new blobs are visible immediately but updates and deletes can take up to 60 seconds to propagate. Strong consistency is opt-in per store or per read, and is slower. No latency figures are published. Source: [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/). No connection to open and no database to wake, so there is no cold-start cost beyond the function itself.
- **Bake/cache**: Edge caching is built in. Build plugins and file-based uploads write to deploy-specific stores, which are tied to a deploy; site-wide stores survive deploys. Same source. For the admin, use strong consistency on reads so the owner sees her own save immediately.
- **Write path**: `setJSON` from the save function. Last write wins; no built-in concurrency control beyond the conditional-write options. One JSON blob per Board makes a save a single write.
- **Backup/export**: No bulk export or backup feature is described. You can download individual blobs in the UI, or script `list()` + `get()` and store the output yourself. Local dev uses a sandbox and cannot read production data. Source: [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/).
- **Login/media**: It can store files, but is not a media pipeline. Netlify Identity is documented as a current feature on credit-based plans ([Identity](https://docs.netlify.com/security/secure-access-to-sites/identity/)), while Git Gateway is marked deprecated with only major security fixes ([Git Gateway](https://docs.netlify.com/manage/security/secure-access-to-sites/git-gateway/)).
- **Fit**: Lowest upkeep for the current host and a close match to "one document per Board". Costs: lock-in to Netlify, unclear metering, no turnkey backup, and eventual consistency to design around.

### 3. Hosted Postgres: Neon and Netlify Database

**Neon (direct)**

- **Free plan**: 100 projects, 100 CU-hours per project per month, 1 GB Postgres storage per project, 5 GB egress per project per month, 6 hours of free instant restore (capped at 1 GB of change history). Hitting compute or egress limits suspends compute until the next period; data is not deleted. Source: [Neon plans](https://neon.com/docs/introduction/plans).
- **Idle behaviour/cold start**: Compute suspends after 5 minutes idle and cannot be disabled on Free. Waking "typically takes a few hundred milliseconds", plus distance and other services in the path. Source: [Neon connection latency](https://neon.com/docs/connect/connection-latency). Neon recommends application-level caching for hot reads. Same source. I found no statement that inactive Free projects are deleted.
- **From a function**: The serverless driver's `neon()` sends each query as an HTTP request and is described as the fastest option for single queries; no figures are given, and the page does not mention Netlify Functions ([serverless driver](https://neon.com/docs/serverless/serverless-driver)). Standard `pg` over TCP also works.
- **Bake/cache**: Build-time query or CDN-cached function (cross-cutting section).
- **Write path**: SQL from a function. Real transactions and constraints.
- **Backup/export**: Standard Postgres, so `pg_dump` works (general Postgres capability; the 6-hour restore window above is the only built-in Free recovery).
- **Login/media**: Neon's plans page lists Neon Auth (managed Better Auth, up to 60,000 MAU per project), a Data API, and Object Storage (5 GB per project) on Free, without stating a beta/GA status ([Neon plans](https://neon.com/docs/introduction/plans)). Candidate single-vendor answer for the companion decisions.

**Netlify Database (formerly "Netlify DB")**

- **Status/provider**: Generally available since 2026-04-28 as a Netlify primitive ([changelog](https://www.netlify.com/changelog/2026-04-28-netlify-database/)). Netlify's product FAQ says it is built on Neon ([product page](https://www.netlify.com/platform/database.md)). Credit-based plans only.
- **Free plan limits**: 3 databases, 20 branches, 1 compute unit, sleep after 5 minutes only, 5 GB written and 5 GB bandwidth out per billing period, 5 GB max storage, and 48 total compute units per billing period ([billing and usage](https://docs.netlify.com/build/data-and-storage/netlify-database/billing-and-usage/)). Compute costs 10 credits per unit and bandwidth 20 credits per GB, drawn from the same 300 credits as everything else (same page; [credit pricing](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/)). At 10 credits per unit, the whole Free allowance buys at most 30 units, below the 48 cap (my arithmetic; the page I read does not define the size of a compute unit).
- **Storage price**: the launch changelog says storage is free "until July 1, 2026" and does not say what happens after; the billing page now says "free for now" with advance notice promised. Treat storage pricing as unsettled ([changelog](https://www.netlify.com/changelog/2026-04-28-netlify-database/), [billing](https://docs.netlify.com/build/data-and-storage/netlify-database/billing-and-usage/)).
- **Cold start**: "Typically well under a second", not guaranteed; the timeout cannot be changed on Free ([sleep on inactivity](https://docs.netlify.com/build/data-and-storage/netlify-database/configure-sleep-on-inactivity/)).
- **Backups**: 3 days of daily backups plus the latest publish backup on Free; restore is a whole-branch replace done by a Team Owner ([backup and recovery](https://docs.netlify.com/build/data-and-storage/netlify-database/backup-and-recovery/)). The page does not describe a `pg_dump`-style export, though `getConnectionString()` exposes a standard Postgres URL ([API](https://docs.netlify.com/build/data-and-storage/netlify-database/api/)).
- **Fit**: Convenient on Netlify (preview-branch databases, migrations on deploy), but the credit coupling is the risk: database compute can contribute to exhausting the credits that keep the site live.

**Supabase**

- **Free plan**: two free projects, 500 MB database, 5 GB egress, 1 GB file storage, 50,000 MAU ([billing](https://supabase.com/docs/guides/platform/billing-on-supabase)).
- **Pausing**: "We may pause applications on the Free Plan that exhibit low activity in a 7-day period." ([going to prod](https://supabase.com/docs/guides/deployment/going-into-prod)). The owner is emailed about a week before; a paused project can be resumed from the dashboard for up to 1 year; a few requests per day avoid pausing ([project pausing](https://supabase.com/docs/guides/platform/free-project-pausing.md)). If visitors are served baked JSON, the database sees only admin traffic and could pause between editing sessions.
- **Backups**: Free projects cannot download backups; Supabase recommends regular `supabase db dump` and off-site copies. Daily backups are Pro and above, PITR is a paid add-on ([backups](https://supabase.com/docs/guides/platform/backups), [going to prod](https://supabase.com/docs/guides/deployment/going-into-prod)).
- **Login/media**: Auth (50,000 MAU) and Storage (1 GB) are part of the same project, so one vendor can answer all three decisions.
- **Latency**: Not stated on the pages I read.

### 4. Firestore (Firebase)

- **Free quota**: 1 GiB stored, 50,000 reads/day, 20,000 writes/day, 20,000 deletes/day, 10 GiB outbound per month, one free database per project; max document 1 MiB ([quotas](https://firebase.google.com/docs/firestore/quotas), [pricing](https://firebase.google.com/pricing)).
- **Metering fit**: reads are per document. A Board of a few hundred items fetched whole is a few hundred reads, so 50,000 reads/day is on the order of a few hundred Board loads a day (my arithmetic). One document per Board avoids this.
- **Latency/cold start**: Not stated on the pages I read. There is no idle pausing documented there.
- **Backup/export**: Managed export needs billing enabled (Blaze), writes LevelDB-format files to a Cloud Storage bucket, and costs a read per exported document. PITR-based export is limited to the past 7 days and PITR must be enabled ([export/import](https://firebase.google.com/docs/firestore/manage-data/export-import)). Not human-friendly.
- **Login/media**: Authentication 50K MAU on Spark (phone auth excluded). Cloud Storage is not available on Spark and requires Blaze, which took effect 2026-02-03 ([pricing](https://firebase.google.com/pricing), [storage changes](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024)). So media (and a proper backup) pushes the project to a billing-enabled plan with a card on file.
- **Fit**: Works technically but is the weakest on cost-surprise, export and media.

### 5. Cloudflare D1 and KV

**D1 (SQLite)**

- **Free plan**: 5 million rows read/day, 100,000 rows written/day, 5 GB total storage, 10 databases, 500 MB max per database on Free. Exceeding daily limits makes queries error until 00:00 UTC; paid plans lift this ([D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [limits](https://developers.cloudflare.com/d1/platform/limits/)).
- **Latency**: no figures. The primary is in one location; global read replication with a Sessions API (sequential consistency, read-your-writes) exists but its availability on Free and its beta/GA status are not stated, and the Sessions API is Worker-binding only ([read replication](https://developers.cloudflare.com/d1/best-practices/read-replication/)). Each Worker invocation is limited to 50 queries on Free ([limits](https://developers.cloudflare.com/d1/platform/limits/)); `db.batch()` counts as one.
- **Access from outside Cloudflare**: The binding is the primary path. From a Netlify function you would use the REST API; the limits page notes REST requests must complete within 30 seconds. I did not verify REST throughput.
- **Backup/export**: Time Travel restores to any minute in the last 7 days on Free (30 on Paid); export to R2 via REST API and Workflows is documented ([Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)).
- **Login/media**: R2 object storage free tier is 10 GB-month, 1M Class A and 10M Class B operations per month, free egress ([R2 pricing](https://developers.cloudflare.com/r2/pricing/)). Cloudflare Access could front an admin, but I could not confirm its free-tier user limit from the pages I fetched, so it is not claimed here. Cloudflare Pages Free allows 500 builds per month ([Pages limits](https://developers.cloudflare.com/pages/platform/limits/)).
- **Fit**: Strong on quotas, backup and a one-vendor stack, but it is only pleasant if the app's functions move to Workers. The ticket says hosting is not fixed.

**KV**

- **Free plan**: 100,000 reads/day, 1,000 writes/day, 1,000 deletes/day, 1,000 list requests/day, 1 GB ([KV pricing](https://developers.cloudflare.com/kv/platform/pricing/)).
- **Behaviour**: Writes go to central stores and locations cache values after reading; hot reads are fast, a first global read is slowest; other locations may show changes only after 60 seconds or more; cache TTL defaults to 60 seconds; poor fit for data needing atomic read-modify-write ([how KV works](https://developers.cloudflare.com/kv/concepts/how-kv-works/)).
- **Fit**: Reasonable as the published-layout cache in front of D1 or another store; not a primary store for an editor that expects instant read-after-write.

### 6. Turso (libSQL/SQLite)

- **Free plan**: 100 databases, 5 GB, 500 million rows read and 10 million rows written per month, 1-day point-in-time restore, community support. There is no overage option: exceeding any single limit blocks your databases until you upgrade. Restoring a database deleted on Free "is not guaranteed" ([pricing](https://turso.tech/pricing.md)).
- **Idle behaviour - sources conflict, unresolved**: the March 2025 plan announcement says Free databases no longer have cold starts and stay responsive however long inactive ([blog](https://turso.tech/blog/turso-cloud-debuts-the-new-developer-plan)), but the current CLI docs still say "Databases get archived after 10 days of inactivity for users on a free plan" and can be unarchived with a command ([unarchive docs](https://docs.turso.tech/cli/group/unarchive)). I could not tell which is current.
- **Latency**: Commits are acknowledged only after data is stored in S3/S3-Express, adding up to 100 ms of commit latency on Free ([durability](https://docs.turso.tech/cloud/durability)). Embedded replicas (local-file reads) need a filesystem and "can't be used in serverless environments without a filesystem" ([embedded replicas](https://docs.turso.tech/features/embedded-replicas/introduction)), so a function would use the remote HTTP client.
- **Login/media**: None.
- **Fit**: Good quotas and a simple model, but the archiving ambiguity, the hard block on overage and the absence of auth or media make it a data store only.

### 7. Content as files in git

**Option A: Git-backed CMS (Decap or TinaCMS)**

- **Decap CMS**: a React app that writes content as commits to GitHub, GitLab, Bitbucket and others; it also lists Azure, Gitea/Forgejo and Git Gateway backends ([intro](https://decapcms.org/docs/intro/), [backends](https://decapcms.org/docs/backends-overview/)). With the GitHub backend, editors need a GitHub account with push access to the content repository, and Git LFS is not supported ([GitHub backend](https://decapcms.org/docs/github-backend/)). Netlify's Git Gateway is deprecated ([Git Gateway](https://docs.netlify.com/manage/security/secure-access-to-sites/git-gateway/)). Decap Turbo is a hosted backend that runs the OAuth proxy and caching proxy for you; I could not retrieve its pricing ([backends](https://decapcms.org/docs/backends-overview/)).
- **TinaCMS**: Free tier is 2 users, unlimited projects, 100 GB/month bandwidth, 100 MB asset cap; Team is $24 per project per month ([pricing](https://tina.io/pricing)). Self-hosting needs a database adapter (the database is an index; the Markdown/JSON files stay the source of truth), an auth provider and a Git provider, and can run on Netlify ([self-hosted](https://tina.io/docs/self-hosted/overview/)).
- **Fit to Boards**: Both are form-based CMSs for fields and galleries. Neither natively provides a drag-position editor, so the existing Editor would still need its own save path. They suit Projects and Galleries better than layouts.

**Option B: Commit JSON from a function and rebuild on save**

- **Write path**: A function calls the GitHub contents API. Updating a file requires its current blob `sha`, can return 409, and the docs say such calls must be made serially ([GitHub contents API](https://docs.github.com/en/rest/repos/contents)). Each save triggers a build and deploy before visitors see it.
- **Cost on Netlify Free**: a production deploy costs 15 credits against a hard 300-credit limit that pauses the site when exhausted ([credit pricing](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/), [how credits work](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/)). At 15 credits each, 20 deploys would consume the entire monthly allowance (my arithmetic). Dragging a layout produces many saves, so this needs a "Publish" button, not save-on-every-move. On Cloudflare Pages, Free allows 500 builds a month ([Pages limits](https://developers.cloudflare.com/pages/platform/limits/)).
- **Reads**: Static files from the CDN; no database, no cold start, no pausing.
- **Backup/export**: The repository is the backup and full history; the export format is the files themselves.
- **Login/media**: The write function still needs an authenticated admin, and uploaded media would live in the repo (size-bound) or elsewhere.

## Comparison

"Reads at runtime" is the cold-path cost if you do not bake or cache. All options can be baked at build time or CDN-cached.

| Option | Free tier (key limits) | Idle pause / cold start | Write path | Backup / export | Covers login / media |
|---|---|---|---|---|---|
| Atlas M0 | 0.5 GB, 100 ops/s, 500 conns | Pauses after 30 days with zero connections; no wake-up latency stated | Existing function + driver | `mongodump` by hand; free backups only private preview | Neither |
| Netlify Blobs | Metering unclear (credits); 5 GB per object | None; eventual consistency up to 60 s (strong opt-in) | `setJSON` from function; last write wins | No bulk export; script `list`+`get` | Neither turnkey (Identity exists) |
| Neon | 1 GB, 100 CU-hrs, 5 GB egress per project | Suspends after 5 min; wake "a few hundred ms" | SQL from function | `pg_dump`; 6 h restore | Auth (60k MAU) and Object Storage (5 GB) |
| Netlify Database | 5 GB, 48 compute units, 10 credits/unit from the 300-credit pool | Sleeps after 5 min; "well under a second" | SQL from function | 3 daily backups; whole-branch restore | Neither |
| Supabase | 500 MB, 2 projects, 5 GB egress | Paused after ~7 days low activity; resume up to 1 year | SQL/REST | Free: no downloads; use `db dump` | Auth (50k MAU) and Storage (1 GB) |
| Firestore | 1 GiB, 50k reads/20k writes per day | No pausing stated | SDK from function | Export needs billing; LevelDB format | Auth yes; Storage needs Blaze |
| Cloudflare D1 | 5M reads/100k writes per day, 5 GB | None stated; replicas optional | Worker binding (or REST) | Time Travel 7 days; export to R2 | R2 10 GB free; Access limit unconfirmed |
| Cloudflare KV | 100k reads/1k writes per day | Eventual, 60 s+ | Worker or API | Scripted | R2 as above |
| Turso | 5 GB, 500M reads/10M writes per month; hard block | Conflicting: no sleep (2025 blog) vs archive after 10 days (docs) | HTTP client from function | 1-day PITR | Neither |
| Git + Decap/Tina | Free CMS; Tina 2 users | None | Commit via CMS or GitHub API, then rebuild | Git history | Login via GitHub (Decap) or Tina auth |
| Git JSON + rebuild | Free; deploys cost credits | None | GitHub API (serial), publish step | Git history | Needs own admin login |

## Opinion (mine, not established fact)

Shortlist two, chosen by the hosting decision:

1. **Cloudflare D1 (plus R2), if hosting is free to move.** The free quotas are far above this site's needs, Time Travel and R2 export give real backups with no extra work, and it keeps database, media and the function runtime in one place. The cost is moving the functions to Workers, so it should be decided with the hosting ticket.
2. **Netlify Blobs with one JSON document per Board and Project, if the site stays on Netlify.** The data is read whole and written by one person, so documents fit, there is no connection or wake-up to manage, and edge caching is built in. Its risks are the opaque credit metering, no turnkey export (budget for a small backup script) and the 60-second eventual consistency, which strong reads in the Editor avoid.

Why not the rest: Atlas is the cheapest to keep but leaves a separate vendor and manual backups, so it is the sensible do-nothing baseline. Neon is a good SQL choice and bundles auth and storage, but its 5-minute wake-up and the per-month compute hours add moving parts that baking the data would make unnecessary. Netlify Database ties database spend to the credits that keep the site online. Supabase's pausing and no-download backups are a poor fit for low traffic. Firestore needs a billing account for media and export. Turso has an unresolved idle-archive question. Git-with-rebuild is attractive for backup and zero runtime reads, but at 15 credits per deploy it only works on Netlify Free with an explicit publish step.

## Open questions

- Whether the existing Netlify account is on the credit-based Free plan or a legacy plan.
- Netlify Blobs credit metering and beta status (docs disagree or are silent).
- Turso free-plan archiving after 10 days (docs conflict).
- Cloudflare Access free-tier user limit, and D1 read replication availability on Free.
- Real function-to-store latency for any option; nobody publishes one, so measure before committing.
