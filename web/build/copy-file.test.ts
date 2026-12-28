import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, expect, test } from 'vitest'
import { fetchCopy, readCopyFile } from './copy-file.ts'

const folder = mkdtempSync(join(tmpdir(), 'lizwood-'))
afterAll(() => rmSync(folder, { recursive: true }))

test('the copy fetched is the copy the build reads', async () => {
  const file = join(folder, 'new/copy.json')
  expect(await fetchCopy(() => Promise.resolve([[{ number: 7, site: '{"shape":1}' }]]), file)).toBe(7)
  expect(readCopyFile(file)).toEqual({ number: 7, site: { shape: 1 } })
})

test('a database with no copy stops the build and says so', async () => {
  await expect(fetchCopy(() => Promise.resolve([[]]), join(folder, 'none.json'))).rejects.toThrow('no published copy')
})

test('a build without a fetched copy says what to do', () => {
  expect(() => readCopyFile(join(folder, 'none.json'))).toThrow('Fetch the published copy first')
})
