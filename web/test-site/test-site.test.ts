import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { publicPages } from '../src/content/public-pages.ts'
import { pictures, pieces, placements } from './boards.ts'
import { galleries, site } from './site.ts'

// The test site stands in for the real one, so it has to obey the same rules.

const media = join(import.meta.dirname, 'media')
const files = readdirSync(media, { recursive: true, encoding: 'utf8' }).map((name) => name.replaceAll('\\', '/'))
const pages = publicPages(site)
const arrangementsOf = (pieceId: string) =>
  placements.filter((p) => p.pieceId === pieceId).map((p) => p.arrangement).sort()

test('every picture has its real size', () => {
  for (const picture of pictures) {
    const png = readFileSync(join(media, picture.file))
    expect([picture.file, png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([picture.file, picture.width, picture.height])
  }
})

test('every file named exists, letter case included', () => {
  const named = [...pages.map((p) => p.image), ...pictures.map((p) => p.file), ...Object.values(galleries).flat()]
  expect(named.filter((file) => !files.includes(file))).toEqual([])
})

test('a Decoration is on one Arrangement and everything else on both', () => {
  for (const piece of pieces) {
    const count = piece.kind === 'decoration' ? 1 : 2
    expect([piece.id, new Set(arrangementsOf(piece.id)).size]).toEqual([piece.id, count])
    expect([piece.id, arrangementsOf(piece.id).length]).toEqual([piece.id, count])
  }
})

test('every reference leads somewhere', () => {
  const ids = pictures.map((p) => p.id)
  const used = [
    ...pieces.map((p) => p.pictureId),
    ...pieces.flatMap((p) => p.pin?.pictureId ?? []),
    ...placements.flatMap((p) => p.pictureId ?? []),
  ]
  expect(used.filter((id) => !ids.includes(id))).toEqual([])
  expect(placements.filter((p) => !pieces.some((piece) => piece.id === p.pieceId))).toEqual([])

  const paths = pages.map((p) => p.path)
  expect(pieces.filter((p) => !paths.includes(p.board))).toEqual([])
  expect(pieces.filter((p) => p.link?.startsWith('/') && !paths.includes(p.link))).toEqual([])
})
