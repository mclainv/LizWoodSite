import { expect, test } from 'vitest'
import type { Piece, SeenMap } from '../content/board.ts'
import { pressedAt } from './pressed.ts'

// On the phone Board. Pictures are square and 100 units across unless a test
// says otherwise, each with a 20 unit Pin in the middle of its top edge.

type Change = Partial<Omit<Piece, 'kind' | 'pin'>> & { rotation?: number; width?: number; seen?: SeenMap; pinWidth?: number }

const spotted = (
  id: string, x: number, y: number, stack: number,
  { rotation = 0, width = 100, seen, picture = { file: '', width: 50, height: 50 }, ...rest }: Change,
) => ({
  id,
  alt: '',
  link: null,
  picture: { ...picture, ...(seen && { seen }) },
  spots: { phone: { x, y, width, rotation, stack } },
  ...rest,
})
const item = (id: string, x: number, y: number, stack: number, { pinWidth = 20, ...change }: Change = {}): Piece => ({
  ...spotted(id, x, y, stack, change),
  kind: 'item',
  pin: { picture: { file: 'pin.png', width: 10, height: 10 }, x: 0.5, y: 0, width: pinWidth, rotation: 0 },
})
/** 100 by 20, and it opens something. */
const label = (id: string, x: number, y: number, stack: number, change: Change = {}): Piece => ({
  ...spotted(id, x, y, stack, { link: { to: 'page', path: '/' }, picture: { file: '', width: 50, height: 10 }, ...change }),
  kind: 'label',
  pin: null,
})

/** A picture that can only be seen in its left half. */
const LEFT_HALF: SeenMap = { w: 2, h: 1, cells: btoa('\u0080') }

const mouse = (pieces: Piece[], x: number, y: number) => pressedAt(pieces, 'phone', { x, y })
/** A finger that covers 44 units. */
const finger = (pieces: Piece[], x: number, y: number) => pressedAt(pieces, 'phone', { x, y }, 44)

test('a press reaches the picture in front', () => {
  const pieces = [item('front', 150, 200, 2), item('back', 200, 200, 1)]
  expect(mouse(pieces, 180, 220)).toEqual({ id: 'front', part: 'piece' })
  expect(mouse(pieces, 230, 220)).toEqual({ id: 'back', part: 'piece' })
  expect(mouse(pieces, 300, 220)).toBeUndefined()
})

test('on a see-through part it reaches what can be seen there', () => {
  const pieces = [item('cut-out', 150, 200, 2, { seen: LEFT_HALF }), item('back', 200, 200, 1)]
  expect(mouse(pieces, 120, 230)).toEqual({ id: 'cut-out', part: 'piece' })
  expect(mouse(pieces, 180, 230)).toEqual({ id: 'back', part: 'piece' })
  expect(mouse([pieces[0]!], 180, 230)).toBeUndefined()
})

test('a picture is pressed as it is turned', () => {
  // A quarter turn clockwise takes its left half to the top.
  const pieces = [item('turned', 150, 200, 1, { rotation: 90, seen: LEFT_HALF })]
  expect(mouse(pieces, 170, 170)).toEqual({ id: 'turned', part: 'piece' })
  expect(mouse(pieces, 170, 230)).toBeUndefined()
})

test('a Label is pressed between its letters too', () => {
  const pieces = [label('words', 150, 200, 2, { seen: LEFT_HALF }), item('back', 150, 220, 1)]
  expect(mouse(pieces, 190, 205)).toEqual({ id: 'words', part: 'piece' })
})

test('a Fixture that opens nothing is pressed through', () => {
  const star: Piece = { ...label('star', 150, 200, 2, { link: null }), kind: 'decoration', pin: null }
  expect(mouse([star, item('back', 150, 220, 1)], 190, 205)).toEqual({ id: 'back', part: 'piece' })
  expect(finger([star], 150, 200)).toBeUndefined()
})

test('a mouse presses a Pin where it is drawn, unless a picture in front covers it there', () => {
  const pieces = [item('a', 150, 200, 1)] // its Pin is from 140 to 160 across and 140 to 160 down
  expect(mouse(pieces, 158, 158)).toEqual({ id: 'a', part: 'pin' })
  expect(mouse(pieces, 150, 142)).toEqual({ id: 'a', part: 'pin' })
  expect(mouse(pieces, 163, 158)).toEqual({ id: 'a', part: 'piece' })
  expect(mouse([...pieces, item('front', 205, 160, 2)], 158, 158)).toEqual({ id: 'front', part: 'piece' })
})

test('a finger presses a Pin anywhere within 44 units of room round its middle', () => {
  const pieces = [item('a', 150, 200, 1)] // the middle of its Pin is at 150, 150
  expect(finger(pieces, 170, 165)).toEqual({ id: 'a', part: 'pin' })
  expect(finger(pieces, 150, 130)).toEqual({ id: 'a', part: 'pin' }) // over paper, above the picture
  expect(finger(pieces, 173, 165)).toEqual({ id: 'a', part: 'piece' })
  expect(finger(pieces, 150, 127)).toBeUndefined()
  expect(mouse(pieces, 170, 165)).toEqual({ id: 'a', part: 'piece' })
})

test('on a small picture that room is at most half its short side, to leave some for opening it', () => {
  const pieces = [item('small', 150, 200, 1, { width: 60 })] // 30 units round 150, 170
  expect(finger(pieces, 163, 180)).toEqual({ id: 'small', part: 'pin' })
  expect(finger(pieces, 167, 180)).toEqual({ id: 'small', part: 'piece' })
})

test('a Pin drawn larger than that is pressed wherever it is drawn', () => {
  const pieces = [item('small', 150, 200, 1, { width: 60, pinWidth: 56 })]
  expect(finger(pieces, 176, 195)).toEqual({ id: 'small', part: 'pin' })
})

test('of two Pins a finger presses the nearer one, even if the other is in front', () => {
  const pieces = [item('left', 150, 200, 2), item('right', 180, 195, 1)] // Pins at 150, 150 and at 180, 145
  expect(finger(pieces, 168, 148)).toEqual({ id: 'right', part: 'pin' })
  expect(finger(pieces, 160, 147)).toEqual({ id: 'left', part: 'pin' })
})

test('a Pin whose middle is hidden is not pressed, unless it can be seen through what is over it', () => {
  const back = item('back', 150, 200, 1) // its Pin is at 150, 150
  expect(finger([back, item('front', 180, 190, 2)], 155, 155)).toEqual({ id: 'front', part: 'piece' })
  expect(finger([back, item('front', 120, 190, 2, { seen: LEFT_HALF })], 155, 155)).toEqual({ id: 'back', part: 'pin' })
})

test('a finger that lands on paper close to a Label presses it', () => {
  const pieces = [label('words', 150, 200, 1), label('others', 150, 240, 2)] // each from 10 above its middle to 10 below
  expect(finger(pieces, 150, 181)).toEqual({ id: 'words', part: 'piece' })
  expect(finger(pieces, 150, 219)).toEqual({ id: 'words', part: 'piece' }) // 9 from this one, and 11 from the other
  expect(finger(pieces, 150, 223)).toEqual({ id: 'others', part: 'piece' })
  expect(finger(pieces, 150, 177)).toBeUndefined()
  expect(finger([...pieces, item('picture', 150, 130, 0)], 150, 179)).toEqual({ id: 'picture', part: 'piece' })
  expect(mouse(pieces, 150, 181)).toBeUndefined()
})
