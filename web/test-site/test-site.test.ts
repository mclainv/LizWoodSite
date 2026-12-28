import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { publicPages } from '../src/content/public-pages.ts'
import { draft } from './draft.ts'
import { fixedPages } from './fixed-pages.ts'

// The test site stands in for the real one. The tables and the build check most
// of its rows; what they can't check is that they describe the files.

const media = join(import.meta.dirname, 'media')
const files = readdirSync(media, { recursive: true, encoding: 'utf8' }).map((name) => name.replaceAll('\\', '/'))

test('every picture has its real size', () => {
  for (const { file, width, height } of draft.media.filter(({ kind }) => kind === 'image')) {
    const png = readFileSync(join(media, file))
    expect([file, png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([file, width, height])
  }
})

test('every file named exists, letter case included', () => {
  const pages = publicPages({ ...fixedPages, categories: fixedPages.categories.map((c) => ({ ...c, projects: [] })) })
  const named = [...draft.media.map(({ file }) => file), ...pages.map(({ image }) => image.replace('/media/', ''))]
  expect(named.filter((file) => !files.includes(file))).toEqual([])
})
