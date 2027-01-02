import { expect, test } from 'vitest'
import { onFrame, pinFrame, type Frame } from '../board/frame.ts'
import { boxOf, framesTouch, moveFrame, pinFrom, pinchFrame, resizeFrame, turnFrame } from './geometry.ts'

const frame: Frame = { x: 100, y: 200, width: 40, height: 20, rotation: 0 }
/** Four points of it, as numbers a person can check. */
const round = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 + 0 : v)))

test('a move goes as far as the pointer does', () => {
  expect(moveFrame(frame, { x: 90, y: 195 }, { x: 120, y: 190 })).toEqual({ ...frame, x: 130, y: 195 })
})

test('a corner resizes in proportion, and the opposite corner stays where it is', () => {
  // From (120, 210), the bottom right, out along the diagonal to twice the size.
  expect(round(resizeFrame(frame, [1, 1], { x: 120, y: 210 }, { x: 160, y: 230 }, 10))).toEqual({
    x: 120, y: 210, width: 80, height: 40, rotation: 0,
  })
  // The top left corner, to half the size: the bottom right one is still at (120, 210).
  expect(round(resizeFrame(frame, [-1, -1], { x: 80, y: 190 }, { x: 100, y: 200 }, 10))).toEqual({
    x: 110, y: 205, width: 20, height: 10, rotation: 0,
  })
})

test('a turned piece resizes along its own diagonal', () => {
  // Turned a quarter: its bottom right corner is now at (90, 220), and the opposite one at (110, 180).
  const turned = { ...frame, rotation: 90 }
  expect(round(resizeFrame(turned, [1, 1], { x: 90, y: 220 }, { x: 70, y: 260 }, 10))).toEqual({
    x: 90, y: 220, width: 80, height: 40, rotation: 90,
  })
})

test('it gets no smaller than the least width, whatever the pointer does', () => {
  expect(resizeFrame(frame, [1, 1], { x: 120, y: 210 }, { x: 0, y: 0 }, 24).width).toBeCloseTo(24)
})

test('the corner keeps its distance to where it was pressed', () => {
  // Pressed 2 off the corner and let go in the same place.
  expect(round(resizeFrame(frame, [1, 1], { x: 122, y: 211 }, { x: 122, y: 211 }, 10))).toEqual(frame)
})

test('the handle turns it round its centre', () => {
  // From below the centre to its left: a quarter turn clockwise.
  expect(round(turnFrame(frame, { x: 100, y: 240 }, { x: 60, y: 200 }, false))).toEqual({ ...frame, rotation: 90 })
  expect(round(turnFrame({ ...frame, rotation: 170 }, { x: 100, y: 240 }, { x: 60, y: 200 }, false))).toEqual({ ...frame, rotation: -100 })
})

test('it catches upright, and with Shift every 10 degrees', () => {
  const below = { x: 100, y: 240 }
  const at = (degrees: number) => ({
    x: 100 - 40 * Math.sin((degrees * Math.PI) / 180),
    y: 200 + 40 * Math.cos((degrees * Math.PI) / 180),
  })
  expect(turnFrame(frame, below, at(1.9), false).rotation).toBe(0)
  expect(turnFrame(frame, below, at(2.1), false).rotation).toBeCloseTo(2.1)
  expect(turnFrame(frame, below, at(14), true).rotation).toBe(10)
  expect(turnFrame({ ...frame, rotation: -3 }, below, at(1), true).rotation).toBe(0)
})

test('two fingers move, resize and turn it at once', () => {
  const from = [{ x: 90, y: 200 }, { x: 110, y: 200 }] as const
  const to = [{ x: 105, y: 190 }, { x: 105, y: 230 }] as const
  expect(round(pinchFrame(frame, from, to, 10))).toEqual({ x: 105, y: 210, width: 80, height: 40, rotation: 90 })
})

test('a Pin sits on its picture and turns with it, and back again', () => {
  const picture = { ...frame, rotation: 90 }
  const pin = { x: 0.5, y: 0, width: 10, rotation: 15 }
  // The middle of the top edge, 10 above the centre, is 10 to its right after a quarter turn.
  const onBoard = pinFrame(picture, pin, 2)
  expect(round(onBoard)).toEqual({ x: 110, y: 200, width: 10, height: 5, rotation: 105 })
  expect(round(pinFrom(picture, onBoard))).toEqual(pin)
})

test('a Pin can hang over the edge of its picture, but not leave it', () => {
  expect(pinFrom(frame, { x: 500, y: 0, width: 10, height: 5, rotation: 0 })).toMatchObject({ x: 1.1, y: -0.1 })
})

test('a point is told as a share of the picture, however that is turned', () => {
  expect(round(onFrame({ x: 120, y: 200 }, frame))).toEqual({ x: 1, y: 0.5 })
  expect(round(onFrame({ x: 100, y: 220 }, { ...frame, rotation: 90 }))).toEqual({ x: 1, y: 0.5 })
})

test('the box round a turned piece', () => {
  expect(round(boxOf({ ...frame, rotation: 90 }))).toEqual({ left: 90, top: 180, right: 110, bottom: 220 })
  expect(framesTouch(frame, { ...frame, x: 135 })).toBe(true)
  expect(framesTouch(frame, { ...frame, x: 145 })).toBe(false)
})
