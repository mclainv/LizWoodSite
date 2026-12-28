import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { PublishedCopy } from '../src/content/published-copy.ts'
import type { RunBatch } from '../src/server/database.ts'
import { NEWEST_COPY } from '../src/server/save-copy.ts'

// The build reads the published copy from a file, not from the database: Vite
// loads its settings several times in one build, and a publish in between must
// not mix two copies.

/** Where the copy waits for the build, relative to web/. The test site has its own, so neither is taken for the other. */
export const COPY_FILES = { real: '.site/copy.json', test: '.site/test-copy.json' }

export type CopyFile = { number: number; site: PublishedCopy }

/** Writes the newest published copy to a file, and answers with its number. */
export async function fetchCopy(run: RunBatch, file: string): Promise<number> {
  const [rows = []] = await run([{ sql: NEWEST_COPY }]).catch((reason: unknown) => {
    // A new database, before its first migration.
    if (String(reason).includes('no such table')) return []
    throw reason
  })
  const row = rows[0]
  if (!row) throw new Error('The database holds no published copy, so there is nothing to build the site from.')
  const copy: CopyFile = { number: Number(row.number), site: JSON.parse(String(row.site)) as PublishedCopy }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(copy))
  return copy.number
}

export function readCopyFile(file: string): CopyFile {
  if (!existsSync(file)) {
    throw new Error(`${file} is missing. Fetch the published copy first (see "Content" in web/README.md).`)
  }
  return JSON.parse(readFileSync(file, 'utf8')) as CopyFile
}
