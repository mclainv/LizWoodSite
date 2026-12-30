import { expect, test } from 'vitest'
import type { Chosen } from './picture.ts'
import { keepUploads } from './uploads.ts'

const file = (name: string) => new File(['bytes'], name)
const chosen = (one: File): Chosen => ({ id: one.name, kind: 'image', file: one, width: 3, height: 2, visible: null })

/** Uploads whose sending the test answers: each `send` waits for `arrive` or `lose`. */
function setUp() {
  const sending: { id: string; arrive: () => Promise<void>; lose: () => Promise<void>; share: (share: number) => void }[] = []
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve))
  const uploads = keepUploads({
    lookAt: async (one) => (one.name.endsWith('.mov') ? { refused: 'Not that.' } : chosen(one)),
    send: ({ id }, share) =>
      new Promise((resolve, reject) => {
        sending.push({
          id, share,
          arrive: () => (resolve({ file: { id, file: id, kind: 'image', width: 3, height: 2 } }), settle()),
          lose: () => (reject(new Error('It did not arrive.')), settle()),
        })
      }),
  })
  const arrived: string[] = []
  const start = (place: string, ...names: string[]) => {
    void uploads.start(place, names.map(file), {}, ({ id }) => arrived.push(id))
    return settle()
  }
  return { uploads, sending, arrived, start, settle, at: (place: string) => uploads.getSnapshot().get(place) }
}

test('several go one after the other, in the order chosen', async () => {
  const { sending, arrived, start, at } = setUp()
  await start('gallery', 'a.png', 'b.png')
  expect(sending.map(({ id }) => id)).toEqual(['a.png'])
  sending[0]!.share(0.5)
  expect(at('gallery')).toMatchObject({ at: 1, count: 2, share: 0.5 })
  await sending[0]!.arrive()
  expect([arrived, at('gallery')]).toMatchObject([['a.png'], { at: 2, count: 2, share: 0 }])
  await sending[1]!.arrive()
  expect([arrived, at('gallery')]).toEqual([['a.png', 'b.png'], undefined])
})

test('one that is refused is told, and the others go', async () => {
  const { sending, arrived, start, at } = setUp()
  await start('gallery', 'clip.mov', 'b.png')
  await sending[0]!.arrive()
  expect(arrived).toEqual(['b.png'])
  expect(at('gallery')).toMatchObject({ at: 0, refused: [{ name: 'clip.mov', why: 'Not that.' }], lost: false })
  // Until the next.
  await start('gallery', 'c.png')
  expect(at('gallery')).toMatchObject({ at: 1, refused: [] })
})

test('one that did not arrive holds up the rest until it is sent again', async () => {
  const { uploads, sending, arrived, start, settle, at } = setUp()
  await start('gallery', 'a.png', 'b.png', 'c.png')
  await sending[0]!.arrive()
  await sending[1]!.lose()
  expect(at('gallery')).toMatchObject({ at: 0, count: 3, lost: true })
  void uploads.again('gallery')
  await settle()
  expect(at('gallery')).toMatchObject({ at: 2, count: 3, lost: false })
  await sending[2]!.arrive()
  await sending[3]!.arrive()
  expect(sending.map(({ id }) => id)).toEqual(['a.png', 'b.png', 'b.png', 'c.png'])
  expect([arrived, at('gallery')]).toEqual([['a.png', 'b.png', 'c.png'], undefined])
})

test('each place goes its own way, and takes nothing more while it is busy', async () => {
  const { sending, start, at } = setUp()
  await start('title', 'a.png')
  await start('gallery', 'b.png')
  await start('title', 'c.png')
  expect(sending.map(({ id }) => id)).toEqual(['a.png', 'b.png'])
  await sending[0]!.arrive()
  expect([at('title'), at('gallery')]).toMatchObject([undefined, { at: 1 }])
})
