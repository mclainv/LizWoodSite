import { env } from 'cloudflare:workers'
import { beforeAll, beforeEach, expect, test } from 'vitest'
import { loadTestSite, migrate, rows, run } from '../../test-site/database.ts'
import { takeFile } from './upload.ts'

beforeAll(migrate)
beforeEach(loadTestSite)

const id = '0b7c2f0e-3f55-4c57-9d0a-5d6f8a3c1e42'
const key = `night-moth-${id}.png`
type Sent = { type?: string; body?: string; length?: number; to?: string; query?: string }
const send = (
  { type = 'image/png', body = 'a picture', length = body.length, to = id, query = 'name=Night%20Moth!.PNG&width=300&height=200' }: Sent = {},
  media: R2Bucket = env.MEDIA,
) =>
  takeFile(
    new Request(`https://site.example/edit/files/${to}?${query}`, {
      method: 'PUT', body, headers: { 'content-type': type, 'content-length': String(length) },
    }),
    { run, media },
  )
const stored = () => rows('SELECT id, file, kind, width, height, visible FROM media WHERE id = ?1', id)
beforeEach(() => env.MEDIA.delete(key))

test('a picture is stored under a name of its own, and answered with its row', async () => {
  const answer = await send()
  const row = { id, file: key, kind: 'image', width: 300, height: 200, visible: null }
  expect(await answer.json()).toEqual({ file: row })
  expect(await stored()).toEqual([row])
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
  const answer = await send({ query: `name=a.png&width=300&height=200&visible=${encodeURIComponent(visible)}` })
  expect((await stored())[0]?.visible).toBe(visible)
  expect(await answer.json()).toMatchObject({ file: { visible } }) // for the preview, before the Draft is read again
})

test.each([
  ['a film', { type: 'video/quicktime' }, 'Only JPEG, PNG and WebP pictures can go here.'],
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

// A film goes up in parts, because Cloudflare takes no request over 100 MB.
const film = `night-moth-${id}.mp4`
const PART = 10 * 2 ** 20
const put = (path: string, body?: string, { type = 'video/mp4', length = body?.length ?? 0 } = {}, media: R2Bucket = env.MEDIA) =>
  takeFile(
    new Request(`https://site.example/edit/files/${id}${path}`, {
      method: 'PUT', body, headers: { 'content-type': type, 'content-length': String(length) },
    }),
    { run, media },
  )
const begin = async () => ((await (await put('?name=Night%20Moth.mp4&width=1920&height=1080')).json()) as { upload: string }).upload
const part = async (upload: string, n: number, body: string) =>
  ((await (await put(`/${n}?upload=${encodeURIComponent(upload)}`, body)).json()) as { etag: string }).etag
const finish = (upload: string, etags: string[]) => put(`/done?upload=${encodeURIComponent(upload)}`, JSON.stringify(etags), { type: 'application/json' })
beforeEach(() => env.MEDIA.delete(film))

test('a film goes up in parts, and is one file in the end', async () => {
  const upload = await begin()
  expect(await env.MEDIA.head(film)).toBeNull()
  const first = 'a'.repeat(PART)
  const etags = [await part(upload, 1, first), await part(upload, 2, 'the end')]
  const row = { id, file: film, kind: 'video', width: 1920, height: 1080, visible: null }
  expect(await (await finish(upload, etags)).json()).toEqual({ file: row })
  expect(await stored()).toEqual([{ ...row, visible: null }])
  const file = await env.MEDIA.get(film)
  expect(file?.size).toBe(PART + 7)
  expect(file?.httpMetadata?.contentType).toBe('video/mp4')
})

test('a film whose last answer never came can be finished again, and begun again', async () => {
  const upload = await begin()
  const etags = [await part(upload, 1, 'a short film')]
  await finish(upload, etags)
  const row = { id, file: film, kind: 'video', width: 1920, height: 1080, visible: null }
  expect(await (await finish(upload, etags)).json()).toEqual({ file: row })
  // It is there already, so there is nothing to send.
  expect(await (await put('?name=other.mp4&width=1920&height=1080')).json()).toEqual({ file: row })
  expect(await (await env.MEDIA.get(film))?.text()).toBe('a short film')
})

test('a film is no larger than its ten parts', async () => {
  const upload = await begin()
  const tooLarge = { refused: 'That video is over 100 MB. The developer can make it smaller.' }
  expect(await (await put(`/11?upload=${upload}`, 'more')).json()).toEqual(tooLarge)
  expect(await (await put(`/1?upload=${upload}`, 'more', { length: PART + 1 })).json()).toEqual(tooLarge)
})

test.each([
  ['a part of a film that was never begun', '/1?upload=nothing', 'bytes'],
  ['a part without its upload', '/1', 'bytes'],
  ['a part that is no number', '/one?upload=x', 'bytes'],
  ['an end without a list', '/done?upload=x', 'nonsense'],
])('%s is a bad request', async (_, path, body) => {
  expect((await put(path, body)).status).toBe(400)
})
