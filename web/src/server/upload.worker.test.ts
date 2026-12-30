import { env } from 'cloudflare:workers'
import { beforeAll, beforeEach, expect, test } from 'vitest'
import { loadTestSite, migrate, rows, run } from '../../test-site/database.ts'
import { takePicture } from './upload.ts'

beforeAll(migrate)
beforeEach(loadTestSite)

const id = '0b7c2f0e-3f55-4c57-9d0a-5d6f8a3c1e42'
const key = `night-moth-${id}.png`
type Sent = { type?: string; body?: string; length?: number; to?: string; query?: string }
const send = (
  { type = 'image/png', body = 'a picture', length = body.length, to = id, query = 'name=Night%20Moth!.PNG&width=300&height=200' }: Sent = {},
  media: R2Bucket = env.MEDIA,
) =>
  takePicture(
    new Request(`https://site.example/edit/files/${to}?${query}`, {
      method: 'PUT', body, headers: { 'content-type': type, 'content-length': String(length) },
    }),
    { run, media },
  )
const stored = () => rows('SELECT id, file, kind, width, height, visible FROM media WHERE id = ?1', id)
beforeEach(() => env.MEDIA.delete(key))

test('a picture is stored under a name of its own, and answered with its row', async () => {
  const answer = await send()
  const row = { id, file: key, kind: 'image', width: 300, height: 200 }
  expect(await answer.json()).toEqual({ file: row })
  expect(await stored()).toEqual([{ ...row, visible: null }])
  const file = await env.MEDIA.get(key)
  expect(file?.httpMetadata?.contentType).toBe('image/png')
  expect(await file?.text()).toBe('a picture')
})

test('sent again, because its answer never came, it is the same file', async () => {
  await send()
  const answer = await send({ body: 'other bytes', query: 'name=other.png&width=300&height=200' })
  expect(await answer.json()).toMatchObject({ file: { id, file: key } })
  expect(await stored()).toHaveLength(1)
  // A file is never changed: browsers keep it for a year.
  expect(await (await env.MEDIA.get(key))?.text()).toBe('a picture')
})

test('it keeps where the picture can be seen', async () => {
  const visible = JSON.stringify({ w: 4, h: 2, cells: btoa('\u00f0') })
  await send({ query: `name=a.png&width=300&height=200&visible=${encodeURIComponent(visible)}` })
  expect((await stored())[0]?.visible).toBe(visible)
})

test.each([
  ['a film', { type: 'video/quicktime' }, 'Only JPEG, PNG and WebP pictures can go on a Board.'],
  ['a picture over 30 MB', { length: 30 * 2 ** 20 + 1 }, 'That picture is over 30 MB. Save it smaller, and try again.'],
])('%s is refused with a reason, and nothing is stored', async (_, what, refused) => {
  const answer = await send(what)
  expect(await answer.json()).toEqual({ refused })
  expect(await stored()).toEqual([])
})

test.each([
  ['no size', { query: 'name=a.png' }],
  ['a size of nothing', { query: 'name=a.png&width=0&height=200' }],
  ['an id that is a path', { to: '..%2Fpins' }],
  ['a map that is not one', { query: 'name=a.png&width=3&height=2&visible=%7B%7D' }],
])('%s is a bad request', async (_, what) => {
  expect((await send(what)).status).toBe(400)
  expect(await stored()).toEqual([])
})

test('if the bucket fails, no row is left that names a missing file', async () => {
  const broken = { put: () => Promise.reject(new Error('R2 is down')) } as unknown as R2Bucket
  await expect(send({}, broken)).rejects.toThrow('R2 is down')
  expect(await stored()).toEqual([])
})
