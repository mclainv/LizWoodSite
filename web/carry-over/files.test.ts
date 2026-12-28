import sharp from 'sharp'
import { expect, test } from 'vitest'
import { oldProjects, visibleCells } from './files.ts'

const picture = (width: number, height: number, solid: { left: number; top: number; width: number; height: number }) =>
  sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: { create: { width: solid.width, height: solid.height, channels: 4, background: 'red' } }, left: solid.left, top: solid.top }])
    .png()
    .toBuffer()

test('a map says which cells of a picture can be seen', async () => {
  // 128 by 32 becomes 64 by 16 cells of 2 by 2 pixels. Only the first 16 pixels of the first 2 rows are solid.
  const map = await visibleCells(await picture(128, 32, { left: 0, top: 0, width: 16, height: 2 }), 128, 32)
  const { w, h, cells } = JSON.parse(map!) as { w: number; h: number; cells: string }
  const bytes = [...Buffer.from(cells, 'base64')]
  expect([w, h, bytes.length]).toEqual([64, 16, 128])
  expect(bytes[0]).toBe(0b11111111)
  expect(bytes.slice(1).every((byte) => byte === 0)).toBe(true)
})

test('a picture that can be seen everywhere needs no map', async () => {
  expect(await visibleCells(await picture(64, 64, { left: 0, top: 0, width: 64, height: 64 }), 64, 64)).toBeNull()
})

test('a Gallery is in the order of its file names, without the Description', () => {
  const names = ['projects/music/a/2Words description.png', 'projects/music/a/3c.png', 'projects/music/a/1b.JPG', 'music/a.png']
  expect(oldProjects(names)).toEqual([
    {
      folder: 'music/a',
      title: 'sidebar/music/a.png',
      description: 'projects/music/a/2Words description.png',
      gallery: ['projects/music/a/1b.JPG', 'projects/music/a/3c.png'],
    },
  ])
})
