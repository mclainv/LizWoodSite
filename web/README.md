# web

The rebuild of lizwood.world: TanStack Start on Vite, deployed to Cloudflare Workers with the `cf` CLI. See `docs/adr/0001` and `docs/adr/0002`.

## Commands

Run everything with Bun from this folder.

| Command | What it does |
| --- | --- |
| `bun install` | Install dependencies |
| `bun run dev` | Local dev server with the test site (local D1 and R2 simulations; Access is skipped) |
| `bun run typecheck` | Generate Worker types, then type-check |
| `bun run lint` | Lint, with rules that read the types |
| `bun run test` | Unit and Workers tests, in a few seconds |
| `bun run test:browser` | Build the tests' version of the site, then run the browser tests against it |
| `bun run fetch-copy` | Fetch the newest published copy, to build real content here. Add `--preview` for the Previews' |
| `bun run build` | Type-check, build and prerender every public page, from the copy fetched last |
| `bun run preview:deploy` | Fetch, build, migrate and deploy a Preview for the current branch |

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

**The test site** (`test-site/`) is a small invented site: three Boards and three Projects, with the awkward cases from the real content. `e2e/seed.ts` loads it into a fresh local database and bucket, through the same tables as the real content, saves its published copy, and then removes two pieces so that the Editor has changes to show. The tests' build shows that copy, and so does any build run with `SITE=test`.

**Logging in.** The `test` mode in `cloudflare.config.ts` is a separate Worker that trusts passes the tests sign themselves, with a key made fresh for each run (`e2e/access-server.ts`, `e2e/pass.ts`). The code that checks passes is the same in every build, and no other mode trusts that key.

**Touch.** `touch()` in `e2e/touch.ts` makes real swipes and holds, in Chromium only. WebKit covers layout and taps, so anything worked by touch also needs a check on a real iPhone.

**The page check** (`build/page-check.ts`) is part of every build, the live one included. The build fails if a public page is missing or lacks its own title and link-preview tags.

**On a pull request into `revamp`**, GitHub runs all of this (`.github/workflows/gate.yml`) and blocks merging until the job named `gate` passes. The repository owner can override it, and can still push small documentation commits directly.

## How requests are served

- **Visitor pages** (`/`, each Category Board, each Project page) are prerendered to static files and served before the Worker runs. The list comes from `publicPages()` in `src/content/public-pages.ts`.
- **Everything else** reaches the Worker (`src/server.ts`): server functions under `/_serverFn/`, media under `/media/` (from R2), and any other address, which gets the SPA shell (`_shell.html`) and is drawn in the browser: the Editor, or the not-found page with status 404.
- **The Editor** (`/edit…`) and the server functions sit behind Cloudflare Access. Every server function also verifies the `Cf-Access-Jwt-Assertion` header, through the global `editorOnly` middleware (`src/start.ts`, `src/server/editor-only.ts`).
- **Prerendering** asks the Worker to render pages with a header carrying a secret made fresh for each build; without it, the Worker never renders a page.
- **Link-preview addresses** are absolute: `lizwood.world` for production builds, the branch's Preview URL for Preview builds (`CLOUDFLARE_PREVIEW_BUILD`). Set `SITE_URL` to override. Images on the page use relative paths.

## Content

**The tables hold only the Draft** (`docs/adr/0004`), and `migrations/` describes them. Previews use the `lizwood-preview` D1 database and the `lizwood-preview-media` and `lizwood-preview-backups` buckets, never production's.

**Pictures are sent in small sizes.** The bucket holds the originals, and `sized()` (`src/content/media-path.ts`) asks Cloudflare for the width a picture is drawn at, from a short fixed list. A file is never changed and its address never reused, so browsers keep it for a year. The local simulator makes the sizes too, so the tests see what a visitor does.

1. **Saving.** `saveCopy()` in `src/server/save-copy.ts` saves the whole Draft as a numbered published copy. Everything that publishes goes through it: the Editor, the tests and scripts.
2. **Fetching.** Before a build, `build/fetch-copy.ts` writes the newest copy that isn't withdrawn to `.site/`. With no copy in the database, the build stops.
3. **Reading.** `siteFrom()` in `src/content/published-copy.ts` turns the copy into the site, and stops the build if anything in it is missing or misplaced.
4. **Showing.** Pages get Projects, Boards and Galleries from the router's context, as a `Source` (`src/content/site.ts`). For visitors that is `published`, where each Board and each Project's Gallery is a file of its own, downloaded when it is opened. In the preview it is the Draft. The build also writes the forwards (`_redirects`) and `published.json`, the number of the copy that is live.

Every write to the Draft goes through `changeDraft()` (`src/server/change-draft.ts`), which counts it and answers with the new version, so publishing and discarding can refuse a Draft that has changed since it was shown. `src/server/draft-tables.ts` holds the tables' column lists: a new column that a copy should hold goes there.

**The ready-made files** are the ones the Editor offers: 25 Pins, 14 stars and 2 arrows. `media.ready` marks them, and the daily job leaves them alone even when nothing uses them.

Home, About and the Categories are not in the database: they are in `src/content/fixed-pages.ts`, with their pictures in `public/`. A Category has two sorts of lettering: `titlePicture`, for the Project pages, and `menuPicture`, for the paper menu.

**The icons** for browser tabs and phones' home screens are in `public/` too: the mark from Liz's logo, without her name, on a square of the site's paper. `favicon.ico` holds three sizes, with the strokes thickened so that they can be made out in a tab. The Android ones may be cropped to a circle, so their mark is smaller.

**A video** of a Gallery is shown as `<video preload="metadata">` with `#t=0.001` on its address, so that phones draw a still frame. Nothing makes the still in advance: the browser fetches the start of the file and its index to draw it, which for the 92 MB video is a few MB. An MP4 with its index at the front would cost less.

**To change what a copy holds**, raise `COPY_SHAPE` and turn older copies into the new form in `siteFrom()`. The newest copy may be older than the code. A column that older copies can do without, as `media.visible` is, needs no new form.

## The Boards by mouse and finger

Everything is in `src/board/`. `pressed.ts` says what is under a point, `usePresses.ts` what a press means, and `useVisit.ts` what it changes.

| | A mouse | A finger |
| --- | --- | --- |
| Opens | A click on a picture or a Label | A tap |
| Unpins | A click on the Pin | A tap on the Pin, or within 44 px of room around its middle |
| Moves an Item | A drag of more than 5 px | A hold of 0.28 s, or a pull sideways. On a sideways phone, where nothing scrolls, a pull any way |
| Scrolls | The wheel | A swipe up or down, wherever it starts. An Item held near the top or bottom of the screen scrolls the Board along |

- **A press goes to what can be seen there.** A browser only knows the box round a picture, so what is under a point is worked out, from the map in `media.visible`. A Label counts as a whole, and a Fixture that opens nothing is pressed through. A picture without a map is solid, which includes all of them in copies saved before 2027.
- **Links stay links and Pins stay buttons.** When the browser clicks on the wrong one, `usePresses.ts` stops that click and sends the same one to the right one. Clicks from the keyboard or a screen reader are left alone.
- **A Pin's room is at most half its picture's short side**, so that there is always some picture left for opening.
- **What a tap, a swipe and a hold are** is in `finger.ts`, which the Editor uses too.
- **The pointing hand and a middle click** still go by the box in front.

## Changing pages

One public page replaces another with "Unpinned" (`src/unpinned/`): the pictures fall off their Pins and the next ones are pinned up, or rise when going back. Pages know nothing of it. It finds a page by `data-paper`, its pieces by `data-piece` and `data-entry`, and takes an `inert` Item to be one that is already falling.

- **How the old page outlives React.** At the router's `onBeforeRouteMount` it is still in the document, so the pictures in view are copied then, as bare new elements in a layer that can't be read out, focused or pressed. At `onRendered` the new page is drawn and scrolled into place under them. Both moments need checking when the router is upgraded.
- **It never holds the visitor up.** The new page works from the start. A press, another change, a scroll or a new width ends the motion at once, and with reduced motion the page simply changes.
- **One turn each.** An Item comes to its spot on a Board at a slight tilt and turns once to hang as it should. It doesn't swing.
- **A Project's page is calm.** Its pictures and Descriptions fade in where they are, and the Item that was pressed fades out where it was. Only on the way back does the first picture travel, to its Item.
- **It makes use of the wait.** On the way to a Board, what leaves falls at once, and each of the next page's pictures is pinned on when it has arrived, whatever the others do. One that takes over 5 seconds shows when it comes, without motion.
- **A Project's main picture is there in time.** A Board fetches it when an Item that opens the Project comes into view (`src/project/fetch-ahead.ts`), after its own pictures, and not for a visitor who saves data. If it is late all the same, the page being left stays up for it, for 1.2 seconds at most.
- **Which Item and first picture are one** (`pairOf`): the one pressed, else one showing the same file, else one of much the same shape, the same words deciding between several.

## Saving to the Draft

The Editor sends `Edits` (`src/editor/edits.ts`): new rows whole, and for rows already there only the columns that change. `saveEdits()` (`src/server/save-edits.ts`) saves them all or not at all.

- **Two people at once.** The last change wins, column by column. An answer whose version is more than one above the last one seen means that someone else changed something too.
- **Sending again is harmless**, so a save whose answer never came can simply be repeated. The Editor makes the ids of new things itself.
- **What was already removed** by someone else is listed in `gone`, and the rest is saved.
- **`{ refused }` and an error differ.** A refusal is worded for Liz and will be the same next time. After an error it is worth trying again. Removing and restoring answer in the same way.
- **What the tables can't insist on** is checked here: a Decoration is on one Arrangement and anything else on both, Boards exist, videos stay in Galleries, and a Project on the site keeps its title picture and its Description.
- **Making a Project or moving it** gives it an address, so those are functions of their own (`src/server/project.ts`). Renaming is an ordinary edit and leaves the address alone.

`src/server/input.ts` says which columns can be sent at all, and checks what is in them.

## The Editor's page

`/edit?board=music` is a Board on the desk, in both Arrangements. `/edit?page=projects` lists the Projects and `/edit?project=<id>` is one of them. `/edit?page=removed` is Recently removed. Publishing is a small window over any of these. All of it is in `src/editor/`.

| Job | Module |
| --- | --- |
| Holds the Draft: shows each change at once, saves them one request at a time, undoes them | `keeper.ts` |
| What `Edits` do to a Draft, and their undo, as the server does it in SQL | `apply-edits.ts` |
| A Board's pieces: what is under a point, moving, restacking. Each change answers with its `Edits` | `desk.ts` |
| The sums for moving, resizing, turning and pinching | `geometry.ts` |
| Mouse, trackpad and fingers | `useHands.ts`, `useZoom.ts` |
| What can be added, and the rows of a new piece | `AddSheet.tsx`, `add.ts` |
| Where a new piece waits | `waiting.ts` |
| Looks at a file, sends it, and keeps count of those on their way | `picture.ts`, `send.ts`, `uploads.ts` |
| What a Project still needs, its state, a Gallery's order | `projects.ts`, `what-changed.ts` |
| The Projects, one Project, dragging a Gallery into order | `Projects.tsx`, `OneProject.tsx`, `useOrder.ts` |
| Words that save themselves | `fields.tsx` |
| The window about publishing, and following a publish until it is live | `PublishSheet.tsx`, `useProgress.ts` |
| What publishing would change, and the words for it | `what-changed.ts`, `sentences.ts` |
| The preview's window and its four screens | `Preview.tsx` |
| What is said of something removed | `RemovedPage.tsx`, `removed.ts` |
| Which page an address means, and where undo leads | `places.ts` |
| One Arrangement, drawn with the site's own `BoardPiece`, and the handles over it | `Stage.tsx` |

- **Nothing changed is lost quietly.** A change stays queued until the site answers for it, and is tried again until then. The words beside Publish say so, and closing the tab asks first.
- **After a refusal, or when someone else changed something,** the Draft is read again and what is still to be sent goes on top.
- **One gesture is one step of undo.** Until it ends, only the piece it is about is drawn again.
- **The drawing is `inert`.** Presses are matched to pieces by sums and by the see-through parts of the pictures (`seen.ts`), not by the browser, because pictures overlap.

### Adding to a Board

A new picture is placed in the view Liz is working in and waits in the other, at a spot worked out once and stored: beside an Item that opens the same thing, hiding at most a fifth of any Item and nothing of a Label or an arrow, and otherwise on free paper or at the foot of a phone Board. While it waits, choosing what it opens moves it beside that.

- **The upload** is `PUT /edit/files/<id>` (`src/server/upload.ts`), behind the same login. It isn't a server function, because those read all they are sent first, and a Worker has 10 ms. The file goes to the bucket unread, and the browser says how large the picture is and where it is see-through.
- **The browser makes the id**, so sending a picture again is harmless.
- **The row goes in before the file.** A picture that never arrived, or was never used, is cleared out by the daily job after 30 days.
- **What is taken** is in `accepted.ts`: JPEG, PNG and WebP up to 30 MB, and in a Gallery MP4 up to 100 MB. An iPhone turns its own photos into JPEGs, because the button asks for those by name. A HEIC file from a computer is refused with a reason.
- **Undoing an addition is a removal**, so the piece is then in Recently removed.

### Projects and Galleries

- **A new Project** is added at once and gets its address with the server's answer. It is Unfinished, and stays out of what is published, until it has all it needs.
- **A video goes up in parts** of 10 MB, because Cloudflare takes no request over 100 MB. After a break, "Try again" goes on from the last part that arrived. R2 drops the parts of an upload that is never finished after 7 days.
- **Files keep going up while Liz is on another page**, because the Editor holds them and not the page (`uploads.ts`). The bar says so, and closing the tab asks first. What arrives for a Project that has been removed meanwhile is not added.
- **Dragging a Gallery** changes each thing's CSS `order` and never moves an element: Safari lets go of the finger when what it holds is moved in the page.
- **The Description picture is always second**, so it belongs to the Project and is not a Gallery entry.

### Publishing, discarding and putting back

- **The window lists what will go live**, then what stays in the Draft because it is Unfinished, then what is worth a look first. Each line leads to its place, and picks the piece it is about.
- **Publishing waits until everything is saved.** The server refuses it if the Draft has changed since it was read. The window then shows what is there now.
- **A publish is followed from anywhere in the Editor.** The button in the bar says "Going live…" or "Didn’t go live". "Try again" publishes the Draft as it is by then.
- **Discarding empties undo**, because the steps no longer fit the Draft. Getting back what was discarded by mistake is described below.
- **Putting something back is one step of undo.** It keeps the removal's id, so the step that removed it can still be undone as well.
- **A Gallery entry whose Project was removed** can only be put back after that Project, and the page says so.

### The preview

`/edit/preview/…` is the public site showing the Draft, Unfinished Projects included. `/edit?…&preview=true` shows it over the Editor, in a frame the size of a laptop, a phone, a tablet or a phone held sideways. `src/preview/` holds it.

- **The pages don't know.** `getRouter()` (`src/router.tsx`) gives them another `Source` and has the router put `/edit/preview` in front of every address, so a `<Link>` stays in the preview by itself. An address read from `window.location` or from a link's `href` has that in front too, and `location.pathname` of the router doesn't.
- **The Draft comes from the Editor around the frame** (`window.draftToPreview`), so what isn't saved yet shows too. In a tab of its own the preview reads the saved Draft from the server.
- **What an Unfinished Project lacks** is left out, and its name is typed where its lettering would be. `siteFromDraft()` ignores what would stop a build.
- **Visitors download none of it** but the few lines of `src/preview/address.ts`.
- **In the tests**, Playwright's own `click()` misses in a frame that is drawn smaller. `press()` in `e2e/preview.spec.ts` presses by where a thing is seen.

`e2e/desk.spec.ts`, `e2e/add.spec.ts`, `e2e/projects.spec.ts`, `e2e/publish.spec.ts`, `e2e/preview.spec.ts` and `e2e/desk-touch.spec.ts` play the server themselves (`e2e/desk.ts`), so each test has a Draft of its own. `e2e/editor.spec.ts` uses the real one.

## Publishing and what surrounds it

The server functions in `src/server/draft.ts` are thin; each job has a module of its own.

| Job | Module |
| --- | --- |
| Publish, how it is going, a failed build | `src/server/publish.ts` |
| Discard the changes, after saving the Draft to `BACKUPS` | `src/server/discard.ts` |
| Remove and restore | `src/server/removal.ts` |
| The address a Project gets | `src/server/address.ts` |
| The daily job: the 30 days, unused files, and Monday's export of every table to `BACKUPS`. Production only: Previews can't run scheduled jobs | `src/server/daily-job.ts` |

- **The deploy hook** is a secret, `DEPLOY_HOOK`. Where it isn't set, publishing saves the copy, starts no build and says so.
- **What is live** is the number in the deployment's own `published.json`.
- **A refusal is an answer, not an error.** `publish()` and `discard()` answer `{ refused }`, worded for Liz. What they throw may be tried again.
- **Something discarded by mistake** can be got back in two ways. For 7 days, D1's Time Travel can put the whole database back to just before, which also undoes everything done since. After that there is the Draft as JSON in `BACKUPS`, under `discard/`, with Recently removed in it. Nothing reads that file back in yet, so its rows are put in by hand.
- **A failed build** is for now noticed after 25 minutes. `buildFailed()` is ready for the queue of build events and the email that are still to be built.

## Deploying

Cloudflare runs `bun run typecheck`, then `build/deploy.ts`, on every push: fetch the copy, build, apply new migrations, deploy. Migrations come last so a failed build changes nothing, and they may only add to the tables, because the old site runs on them until the deploy is done. All Previews share one database, so a branch that must break it needs its own.

Before a deploy, the buckets it names must exist: `lizwood-backups` and `lizwood-preview-backups`, beside the media ones.

A new database needs its first migrations and its first copy by hand, since a build stops without a copy. The carry-over below does both.

## Carrying the old site over

`node carry-over/run.ts` turns the old site's layouts, Projects and pictures into the Draft and published copy 1. Alone it only checks; `--preview` or `--production` loads that database and bucket, replacing everything in them. It refuses once anyone else has published.

What the old site has only as pictures is in `carry-over/words.ts`: names, the words of Descriptions, what each Label opens, and what each picture shows. The folder goes when the old app does.

Cloudflare's deploy key can't reach D1. The build settings therefore hold a second key, `D1_BUILD_TOKEN` ("lizwood builds: D1 only"), which can read and change the account's D1 databases and nothing else. On a developer's machine `cf` uses its own login (`cf auth login`).
