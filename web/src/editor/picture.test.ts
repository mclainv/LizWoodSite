import { expect, test } from 'vitest'
import { mapOf } from './picture.ts'

/** Pixels as a canvas gives them, of which only how solid they are matters. */
const pixels = (...alphas: number[]) => new Uint8ClampedArray(alphas.flatMap((alpha) => [0, 0, 0, alpha]))

test('the map has a bit for each square that shows anything, row by row', () => {
  // 4 by 2 pixels, 2 to a side of each square: only the left square shows, by one pixel.
  expect(mapOf(pixels(0, 0, 0, 0, 0, 255, 0, 40), 2, 1, 2)).toBe('{"w":2,"h":1,"cells":"gA=="}')
})

test('a picture that is solid everywhere needs no map', () => {
  expect(mapOf(pixels(255, 255, 255, 255), 2, 2, 1)).toBeNull()
})
