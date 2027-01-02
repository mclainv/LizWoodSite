import { expect, test } from 'vitest'
import { meaning } from './finger.ts'

const from = { x: 100, y: 300 }
const gone = (x: number, y: number) => ({ x: from.x + x, y: from.y + y })

test.each([
  ['hardly at all', gone(5, 7), 'nothing yet'],
  ['sideways', gone(10, 2), 'lift'],
  ['sideways to the left', gone(-10, -2), 'lift'],
  ['up', gone(1, -10), 'scroll'],
  ['down', gone(0, 12), 'scroll'],
  ['across a corner', gone(9, 8), 'scroll'], // not clearly sideways
])('a finger that has gone %s', (_, to, means) => {
  expect(meaning(from, to, true)).toBe(means)
})

test('where nothing scrolls, a pull any way lifts', () => {
  expect(meaning(from, gone(1, -10), false)).toBe('lift')
  expect(meaning(from, gone(5, 7), false)).toBe('nothing yet')
})
