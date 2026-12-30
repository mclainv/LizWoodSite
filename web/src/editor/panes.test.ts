import { expect, test } from 'vitest'
import { press, shown, startingPanes } from './panes.ts'

test('with nothing remembered, only a wide window starts with both open', () => {
  expect(startingPanes(null, 1500)).toEqual({ menu: true, phone: true })
  expect(startingPanes(null, 1499)).toEqual({ menu: false, phone: false })
  expect(startingPanes('rubbish', 1600)).toEqual({ menu: true, phone: true })
  expect(startingPanes('{"menu":"yes"}', 1200)).toEqual({ menu: false, phone: false })
})

test('what was open last time is open again, at any width', () => {
  expect(startingPanes(JSON.stringify({ menu: true, phone: false }), 1200)).toEqual({ menu: true, phone: false })
  expect(startingPanes(JSON.stringify({ menu: false, phone: true }), 1700)).toEqual({ menu: false, phone: true })
})

test('under 1000 px, opening one closes the other', () => {
  expect(press({ menu: true, phone: false }, 'phone', 900)).toEqual({ menu: false, phone: true })
  expect(press({ menu: true, phone: false }, 'phone', 1000)).toEqual({ menu: true, phone: true })
  expect(press({ menu: false, phone: true }, 'phone', 900)).toEqual({ menu: false, phone: false })
})

test('with both open, a window made narrow shows the phone view alone', () => {
  const both = { menu: true, phone: true }
  expect(shown(both, 999)).toEqual({ menu: false, phone: true })
  expect(shown(both, 1000)).toEqual(both)
  // Pressing Menu then has to show it, not hide what isn't there.
  expect(press(both, 'menu', 900)).toEqual({ menu: true, phone: false })
})
