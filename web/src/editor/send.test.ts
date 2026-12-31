import { expect, test, vi } from 'vitest'
import type { Chosen } from './picture.ts'
import { send } from './send.ts'

const MB = 2 ** 20
const film = (size: number): Chosen => ({
  id: 'an-id', kind: 'video', file: new File([new Uint8Array(size)], 'Film.mp4', { type: 'video/mp4' }), width: 1920, height: 1080, visible: null,
})
const file = { id: 'an-id', file: 'film.mp4', kind: 'video' as const, width: 1920, height: 1080 }

/** A site that takes videos. `lose` says which requests, by number, never get an answer. */
function site(lose: number[] = []) {
  const heard: string[] = []
  const put = vi.fn(async (address: string, body: Blob | string | null, _type: string, onShare?: (share: number) => void) => {
    const [, what = ''] = /an-id\/?(.*)$/.exec(address)!
    heard.push(typeof body === 'string' ? `${what} ${body}` : body ? `${what} ${body.size / MB} MB` : 'begin')
    onShare?.(1)
    if (lose.includes(put.mock.calls.length)) throw new Error('It did not arrive.')
    if (!body) return { upload: `up${put.mock.calls.length}` }
    return typeof body === 'string' ? { file } : { etag: `e${what[0]}` }
  })
  return { put, heard }
}

test('a video goes in parts of 10 MB, and its share counts all of them', async () => {
  const { put, heard } = site()
  const shares: number[] = []
  expect(await send(film(25 * MB), (share) => shares.push(share), put)).toEqual({ file })
  expect(heard).toEqual(['begin', '1?upload=up1 10 MB', '2?upload=up1 10 MB', '3?upload=up1 5 MB', 'done?upload=up1 ["e1","e2","e3"]'])
  expect(shares).toEqual([0.4, 0.8, 1])
})

test('sent again after a part was lost, it goes on from there', async () => {
  const { put, heard } = site([3])
  const chosen = film(25 * MB)
  await expect(send(chosen, () => {}, put)).rejects.toThrow()
  heard.length = 0
  expect(await send(chosen, () => {}, put)).toEqual({ file })
  expect(heard).toEqual(['2?upload=up1 10 MB', '3?upload=up1 5 MB', 'done?upload=up1 ["e1","e2","e3"]'])
})

test('but if nothing more arrived the second time, it starts afresh', async () => {
  const { put, heard } = site([3, 4])
  const chosen = film(15 * MB)
  await expect(send(chosen, () => {}, put)).rejects.toThrow()
  await expect(send(chosen, () => {}, put)).rejects.toThrow()
  heard.length = 0
  expect(await send(chosen, () => {}, put)).toEqual({ file })
  expect(heard[0]).toBe('begin')
})

test('a refusal ends it', async () => {
  const refused = { refused: 'That video is over 100 MB.' }
  expect(await send(film(MB), () => {}, async () => refused)).toEqual(refused)
})
