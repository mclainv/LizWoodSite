import { describe, expect, test } from 'vitest'
import type { Piece, Spot } from '../content/board.ts'
import { boardSize, clampToBoard, drawnWidth, fall, phoneHeight, stackOrder, toBoard } from './coordinates.ts'

const spot = (rest: Partial<Spot>): Spot => ({ x: 195, y: 0, width: 100, rotation: 0, stack: 1, ...rest })

/** A piece whose picture is twice as wide as it is tall. */
const piece = (spots: Piece['spots']): Piece => ({
  id: 'p',
  kind: 'plain',
  pin: null,
  picture: { file: 'wide.png', width: 200, height: 100 },
  alt: '',
  link: null,
  spots,
})

describe('a phone Board ends 104 units below its lowest piece', () => {
  test('below the bottom edge of the lowest one', () => {
    const pieces = [piece({ phone: spot({ y: 200 }) }), piece({ phone: spot({ y: 500 }) })]
    expect(phoneHeight(pieces)).toBe(629) // 500 + 50 / 2 + 104
  })

  test('counting the corner that rotation brings lowest', () => {
    // Half of 200 sin 30 + 100 cos 30 is 93.301.
    expect(phoneHeight([piece({ phone: spot({ y: 400, width: 200, rotation: 30 }) })])).toBeCloseTo(597.301, 3)
    expect(phoneHeight([piece({ phone: spot({ y: 400, width: 200, rotation: -30 }) })])).toBeCloseTo(597.301, 3)
  })

  test('taking proportions from the picture the phone shows', () => {
    const tall = { file: 'tall.png', width: 50, height: 100 }
    expect(phoneHeight([piece({ phone: spot({ y: 500, picture: tall }) })])).toBe(704) // 500 + 200 / 2 + 104
  })

  test('leaving out what only the desktop Arrangement has', () => {
    const pieces = [piece({ phone: spot({ y: 100 }) }), piece({ desktop: spot({ y: 800 }) })]
    expect(phoneHeight(pieces)).toBe(229)
  })
})

test('a desktop Board is always 1500 by 860, a phone Board 390 wide and as tall as its pieces need', () => {
  const board = { path: '/', pieces: [piece({ desktop: spot({ y: 9000 }), phone: spot({ y: 500 }) })] }
  expect(boardSize(board, 'desktop')).toEqual({ width: 1500, height: 860 })
  expect(boardSize(board, 'phone')).toEqual({ width: 390, height: 629 })
})

test('the stack is whole numbers from 1, in each Arrangement its own, ties going to the later piece', () => {
  const at = (id: string, desktop: number, phone: number) => ({
    ...piece({ desktop: spot({ stack: desktop }), phone: spot({ stack: phone }) }),
    id,
  })
  const pieces = [at('a', 89, 1), at('b', 21, 2), at('c', 21.5, 3), at('d', 21, 0)]
  expect(stackOrder(pieces, 'desktop')).toEqual(new Map([['b', 1], ['d', 2], ['c', 3], ['a', 4]]))
  expect(stackOrder(pieces, 'phone')).toEqual(new Map([['d', 1], ['a', 2], ['b', 3], ['c', 4]]))
})

test('a point on the screen is found on the Board at whatever size the Board is drawn', () => {
  const drawn = { left: 100, top: -40, width: 780 } // a phone Board at 2 px to the unit, scrolled down
  expect(toBoard({ x: 300, y: 240 }, drawn, 390)).toEqual({ x: 100, y: 140 })
})

test('a point is kept on the Board', () => {
  const size = { width: 1500, height: 860 }
  expect(clampToBoard({ x: -5, y: 900 }, size)).toEqual({ x: 0, y: 860 })
  expect(clampToBoard({ x: 1600, y: -1 }, size)).toEqual({ x: 1500, y: 0 })
  expect(clampToBoard({ x: 70, y: 80 }, size)).toEqual({ x: 70, y: 80 })
})

describe('the fall', () => {
  test('takes 1.4 s after its pause to cover 620 units', () => {
    const { distance, seconds } = fall(240, 860, 1)
    expect(distance).toBe(620)
    expect(seconds).toBeCloseTo(1.4, 10)
  })

  test('has one acceleration, so half the distance takes 0.707 of the time', () => {
    const { distance, seconds } = fall(100, 720, 2) // 620 px at 2 px to the unit
    expect(distance).toBe(310)
    expect(seconds).toBeCloseTo(0.98995, 5)
  })

  test('is nothing for what is already below the window', () => {
    expect(fall(900, 860, 1)).toEqual({ distance: 0, seconds: 0 })
  })
})

test('how wide a picture is drawn follows the Arrangement the screen shows', () => {
  expect(drawnWidth({ desktop: 300, phone: 130 })).toBe(
    '(orientation: portrait) calc(min(100vw, 600px) / 390 * 130), calc(min(100vw / 1500, 100vh / 860) * 300)',
  )
  // A Decoration is on one Arrangement only.
  expect(drawnWidth({ desktop: 25 })).toBe('calc(min(100vw / 1500, 100vh / 860) * 25)')
  expect(drawnWidth({ phone: 30 })).toBe('calc(min(100vw, 600px) / 390 * 30)')
})
