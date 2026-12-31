// Carries the old site over: its Boards, Projects and media become the Draft,
// and published copy 1. Everything already in the database is replaced.
//   node carry-over/run.ts                  only checks, changes nothing
//   node carry-over/run.ts --preview        into the Previews' database and bucket
//   node carry-over/run.ts --production     into production's
// It can be run again until someone else has saved a copy. The old pictures are
// read from lizwood-client/public. This folder goes when the old app does.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { cf, databaseKey, onCloudflare } from '../build/cloudflare.ts'
import { databases, mediaBuckets } from '../build/databases.ts'
import { insertRows, type DraftRows } from '../build/draft-rows.ts'
import { fixedPages } from '../src/content/fixed-pages.ts'
import { COPY_SHAPE, siteFrom, type CopyTables } from '../src/content/published-copy.ts'
import type { RunBatch, Statement } from '../src/server/database.ts'
import { NEWEST_COPY, saveCopy } from '../src/server/save-copy.ts'
import { draftFrom, type OldSite, type StoredFile } from './draft-from.ts'
import { contentType, megabytes, oldFiles, oldProjects, storedFile } from './files.ts'
import { rehearsalDatabase } from './rehearsal.ts'
import * as words from './words.ts'

const SAVED_BY = 'carry-over'
const web = resolve(import.meta.dirname, '..')

// 1. Read the old site.
const files = oldFiles(join(web, '../lizwood-client/public'))
// About's paragraphs, cut into words and set in shorter lines, so they can be read on a phone.
const fileOf = (path: string) => (path.startsWith('lettering/') ? join(import.meta.dirname, path) : files.at(path))
const read = (file: string) => JSON.parse(readFileSync(join(import.meta.dirname, 'old', file), 'utf8')) as unknown
const boards = Object.fromEntries(
  ['home', 'about', ...fixedPages.categories.map(({ slug }) => slug)].map((board) => [
    board,
    { desktop: read(`${board}.json`), phone: read(`${board}.phone.json`) },
  ]),
) as OldSite['boards']
const inFolder = (folder: RegExp) => files.names.filter((name) => folder.test(name))
const old: OldSite = {
  boards,
  projects: oldProjects(files.names),
  ready: { pin: inFolder(/^tapes\//i), star: inFolder(/^stars\//i), arrow: inFolder(/^arrows\//i) },
}

const items = Object.values(boards).flatMap(({ desktop }) => desktop.draggableImages)
const fixtures = Object.values(boards).flatMap(({ desktop }) => desktop.fixedImages)
const itemPaths = new Set(items.map(({ path }) => files.at(path)))
const paths = new Set(
  [
    ...items.flatMap(({ path, defaultPosition: { pin } }) => [path, pin!.src]),
    ...fixtures.map(({ path }) => path),
    ...Object.values(boards).flatMap(({ phone }) => phone.nodes.flatMap(({ picture }) => picture ?? [])),
    ...old.projects.flatMap(({ title, description, gallery }) => [title, description, ...gallery]),
    ...Object.keys(words.pictures),
    ...Object.values(old.ready).flat(),
  ].map(fileOf),
)
const stored = new Map<string, StoredFile>()
const waiting = [...paths]
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let path = waiting.pop(); path; path = waiting.pop()) stored.set(path, await storedFile(path, itemPaths.has(path)))
  }),
)

// 2. Turn it into the Draft.
const draft = draftFrom(old, words, (path) => stored.get(fileOf(path))!)

// 3. Check it: nothing lost on the way, and the site can be built from it.
const count = (rows: DraftRows) => ({
  Items: rows.piece.filter((p) => p.kind === 'item').length,
  Labels: rows.piece.filter((p) => p.kind === 'label').length,
  'plain Fixtures': rows.piece.filter((p) => p.kind === 'plain').length,
  'Decorations on the desktop': rows.placement.filter((p) => p.piece_id.endsWith('@desktop')).length,
  'Decorations on the phone': rows.placement.filter((p) => p.piece_id.endsWith('@phone')).length,
  Projects: rows.project.length,
  'Gallery images and videos': rows.gallery_entry.length,
  // A copy leaves out the Pins that nothing uses.
  files: rows.media.filter(({ id }) => JSON.stringify([rows.project, rows.gallery_entry, rows.piece, rows.placement]).includes(JSON.stringify(id))).length,
})
console.table(count(draft))
const header = fixtures.filter(({ path }) => /explore|contact|lw-logo|site-credit/i.test(path)).length
const onDesktop = draft.placement.filter((p) => p.arrangement === 'desktop').length
if (onDesktop !== items.length + fixtures.length - header) {
  throw new Error(`The old Boards hold ${items.length + fixtures.length} pieces, ${header} of them the Header and Credit. ${onDesktop} came over.`)
}
const site = siteFrom({ shape: COPY_SHAPE, ...(draft as CopyTables) }, fixedPages)
console.log(`The site can be built from it: ${site.boards.length} Boards, ${site.categories.flatMap((c) => c.projects).length} Projects, ${site.forwards.length} forward(s).`)
await load(rehearsalDatabase(join(web, 'migrations')))
console.log('Loading it worked in a database in memory.')

const which = (['production', 'preview'] as const).find((name) => process.argv.includes(`--${name}`))
if (!which) {
  console.log('Nothing was changed. Add --preview or --production to load it.')
  process.exit()
}

// 4. Load it.
const target = databases[which]
const bucket = mediaBuckets[which]
const run = onCloudflare(target.id)
cf(['d1', 'migrations', 'apply', target.id], { env: databaseKey() })
const [[others] = []] = await run([{ sql: 'SELECT count(*) AS copies FROM published WHERE published_by <> ?', params: [SAVED_BY] }])
if (Number(others?.copies) > 0 && !process.argv.includes('--replace-everything')) {
  throw new Error(`Someone has published from ${target.name} since. Add --replace-everything to throw that away.`)
}

// Files first. A key never means two files, so whatever the database already names is there.
const [known = []] = await run([{ sql: 'SELECT file FROM media' }])
const missing = draft.media.filter(({ file }) => !known.some((row) => row.file === file))
const pathOf = new Map([...stored].map(([path, { id }]) => [id, path]))
console.log(`Uploading ${missing.length} files, ${megabytes(missing.map(({ id }) => pathOf.get(id)!)).toFixed(0)} MB, to ${bucket}.`)
const folder = mkdtempSync(join(tmpdir(), 'lizwood-'))
for (const type of new Set(missing.map(({ file }) => contentType(file)))) {
  const list = join(folder, 'files.json')
  writeFileSync(list, JSON.stringify(missing.filter(({ file }) => contentType(file) === type).map(({ id, file }) => ({ key: file, file: pathOf.get(id) }))))
  // `cf` uploads one file at a time.
  const wrangler = [join(web, 'node_modules/wrangler/bin/wrangler.js'), 'r2', 'bulk', 'put', bucket, '--remote', '-f', list, '--content-type', type, '--concurrency', '6', '-y']
  if (spawnSync(process.execPath, wrangler, { cwd: folder, stdio: ['ignore', 'ignore', 'inherit'] }).status !== 0) throw new Error(`Uploading the ${type} files failed.`)
}
rmSync(folder, { recursive: true })

const number = await load(run)
console.log(`Saved as published copy ${number} in ${target.name}. The next build shows it.`)

/** Replaces the Draft and every copy, saves copy 1, and reads it back. Answers with its number. */
async function load(run: RunBatch) {
  // The rows go in parts, because a command can only be so long. Until the copy is saved, no build shows them.
  const tables = ['placement', 'piece', 'forward', 'gallery_entry', 'project', 'media', 'removal', 'published']
  const statements: Statement[] = [
    ...tables.map((table) => ({ sql: `DELETE FROM ${table}` })),
    { sql: `DELETE FROM sqlite_sequence WHERE name = 'published'` },
    // An Editor still open shows what was here before, so it can't publish or discard.
    { sql: 'UPDATE draft SET version = version + 1' },
    ...insertRows(draft),
  ]
  for (let from = 0; from < statements.length; ) {
    let [to, length] = [from, 0]
    while (to < statements.length && length < 20_000) length += JSON.stringify(statements[to++]).length
    await run(statements.slice(from, to))
    from = to
  }
  const saved = await saveCopy(run, SAVED_BY, fixedPages.categories)
  if ('refused' in saved) throw new Error(saved.refused)

  const [[newest] = []] = await run([{ sql: NEWEST_COPY }])
  const [before, after] = [count(draft), count(JSON.parse(String(newest?.site)) as CopyTables)].map((counts) => JSON.stringify(counts))
  if (before !== after) throw new Error(`Loaded ${before}, and the copy holds ${after}.`)
  return saved.number
}
