import { describe, expect, test } from 'vitest'
import { pairOf } from './motion.ts'
import type { Picture } from './pictures.ts'

const PATH = '/music/merch'
const picture = (file: string, width: number, height: number, rest: Partial<Picture> = {}) =>
  ({ file, width, height, paper: true, falling: false, first: false, ...rest }) as Picture
const item = (id: string, width = 300, height = 400, file = `${id}.png`) =>
  picture(file, width, height, { id, opens: PATH })
const project = (first = picture('top.png', 600, 700, { first: true })) => [first, picture('second.png', 600, 700)]
const chosen = (items: Picture[], wanted?: string) => pairOf(items, project(), PATH, wanted)?.item.id

describe('which Item and which first picture are one', () => {
  const tee = item('tee')
  const top = item('top')

  test('the one that was pressed, whatever it shows', () => {
    expect(chosen([tee, top], 'tee')).toBe('tee')
    expect(chosen([top, item('wide', 400, 200)], 'wide')).toBe('wide')
  })

  test('else the one showing the first picture itself', () => {
    expect(chosen([tee, top])).toBe('top')
  })

  test('else, of the ones near it in shape, the one described in the same words', () => {
    const described = { ...item('described', 300, 400), words: 'A top' }
    const nearer = item('nearer', 300, 360)
    const first = picture('top.png', 600, 700, { first: true, words: 'A top' })
    expect(pairOf([nearer, described], [first], PATH)?.item.id).toBe('described')
    expect(pairOf([nearer, item('other')], [{ ...first, words: '' }], PATH)?.item.id).toBe('nearer')
  })

  test('else the one nearest to it in shape, and none if no shape is near', () => {
    expect(chosen([item('flat', 400, 300), item('near', 300, 360)])).toBe('near')
    expect(chosen([item('flat', 400, 300)])).toBeUndefined()
  })

  test('only one that opens this Project and is not falling', () => {
    expect(chosen([{ ...top, opens: '/music/other' }])).toBeUndefined()
    expect(chosen([{ ...top, falling: true }], 'top')).toBeUndefined()
  })

  test('nothing where the first picture is not in view', () => {
    expect(pairOf([top], [picture('second.png', 600, 700)], PATH, 'top')).toBeUndefined()
  })

  test('two of alike shape are taken to be one picture', () => {
    expect(pairOf([item('tee')], project(), PATH, 'tee')?.alike).toBe(true)
    expect(pairOf([item('wide', 400, 200)], project(), PATH, 'wide')?.alike).toBe(false)
  })
})
