import { env } from 'cloudflare:workers'
import { beforeAll, expect, test } from 'vitest'
import { serveMedia } from './media'

beforeAll(async () => {
  await env.MEDIA.put("night's-garden/moth film.mp4", '0123456789', { httpMetadata: { contentType: 'video/mp4' } })
})

const film = "https://site.example/media/night's-garden/moth%20film.mp4"
const get = (url: string, init?: RequestInit) => serveMedia(new Request(url, init), env.MEDIA)
const bodyOf = async (response: Response) => new TextDecoder().decode(await response.arrayBuffer())

test('a file is served whole, with its type', async () => {
  const response = await get(film)
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toBe('video/mp4')
  expect(response.headers.get('content-length')).toBe('10')
  expect(await bodyOf(response)).toBe('0123456789')
})

test.each([
  ['bytes=2-5', 'bytes 2-5/10', '2345'],
  ['bytes=7-', 'bytes 7-9/10', '789'],
  ['bytes=-3', 'bytes 7-9/10', '789'],
  ['bytes=8-99', 'bytes 8-9/10', '89'],
])('a phone asking for %s of a video gets just that part', async (range, contentRange, body) => {
  const response = await get(film, { headers: { range } })
  expect(response.status).toBe(206)
  expect(response.headers.get('content-range')).toBe(contentRange)
  expect(response.headers.get('content-length')).toBe(String(body.length))
  expect(await bodyOf(response)).toBe(body)
})

test('a browser that already has the file is not sent it again', async () => {
  const etag = (await get(film)).headers.get('etag')!
  const response = await get(film, { headers: { 'if-none-match': etag } })
  expect(response.status).toBe(304)
  expect(await bodyOf(response)).toBe('')
})

test('browsers keep a file for a year, because its address never gets another file', async () => {
  expect((await get(film)).headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
})

test('a file that does not exist is a 404, which nothing remembers', async () => {
  const response = await get('https://site.example/media/nothing.png')
  expect(response.status).toBe(404)
  expect(response.headers.get('cache-control')).toBe('no-store')
})

test('asked for a small size, it answers with the original', async () => {
  const small = "https://site.example/cdn-cgi/image/width=120,quality=75,format=auto/media/night's-garden/moth%20film.mp4"
  expect(await bodyOf(await get(small))).toBe('0123456789')
})

test('an address that cannot be decoded is a 400', async () => {
  expect((await get('https://site.example/media/%E0%A4%A')).status).toBe(400)
})

test('an uploaded file can never run as a page on the site', async () => {
  const headers = (await get(film)).headers
  expect(headers.get('x-content-type-options')).toBe('nosniff')
  expect(headers.get('content-security-policy')).toContain('sandbox')
})
