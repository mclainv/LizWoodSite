import { expect, test } from 'vitest'
import type { ArrangementName } from '../content/board.ts'
import { frameOf, onFrame, type Frame } from '../board/frame.ts'
import type { DeskPiece } from './desk.ts'
import { boxOf, framesTouch } from './geometry.ts'
import { waitingSpot } from './waiting.ts'

const opens = (project: string | null) => ({ project, board: null, url: null })
const photo = { file: 'photo.jpg', width: 300, height: 200 }

/** Something 150 by 100 on both Arrangements. */
function piece(id: string, x: number, y: number, rest: Partial<Pick<DeskPiece, 'kind' | 'opens'>> & { stack?: number } = {}): DeskPiece {
  const spot = { x, y, width: 150, rotation: 0, stack: rest.stack ?? 1 }
  return {
    id, picture: photo, alt: id, link: null, waiting: [], pin: null, kind: 'item', opens: opens(null), ...rest,
    spots: { desktop: spot, phone: spot },
  } as DeskPiece
}
const put = (pieces: DeskPiece[], arrangement: ArrangementName, project: string | null = null) => {
  const spot = waitingSpot(pieces, arrangement, { kind: 'item', picture: photo, opens: opens(project) })
  return { spot, frame: { ...spot, height: (spot.width * photo.height) / photo.width } }
}
/** The share of `under` that `over` lies on, from 10,000 points. */
function hidden(under: Frame, over: Frame): number {
  let covered = 0
  for (let i = 0; i < 10_000; i++) {
    const at = { x: under.x + (((i % 100) + 0.5) / 100 - 0.5) * under.width, y: under.y + ((Math.floor(i / 100) + 0.5) / 100 - 0.5) * under.height }
    const { x, y } = onFrame(at, over)
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) covered++
  }
  return covered / 10_000
}

test('it waits beside what opens the same Project, hiding little of it and none of a Label', () => {
  const boats = piece('boats', 700, 400, { opens: opens('boats'), stack: 4 })
  const label = piece('label', 700, 500, { kind: 'label', opens: opens('boats'), stack: 7 })
  const other = piece('other', 200, 400, { opens: opens('masks') })
  const { spot, frame } = put([boats, label, other], 'desktop', 'boats')
  expect(framesTouch(frame, frameOf(boats, 'desktop', 'piece'))).toBe(true)
  expect(hidden(frameOf(boats, 'desktop', 'piece'), frame)).toBeLessThanOrEqual(0.22)
  expect(hidden(frameOf(label, 'desktop', 'piece'), frame)).toBe(0)
  expect(spot.stack).toBeGreaterThan(7)
  // As large as what it waits beside.
  expect(spot.width).toBeCloseTo(150, 0)
})

test('with nothing to be beside, it waits on free paper, clear of the Header', () => {
  const pieces = [piece('a', 300, 300), piece('b', 800, 300), piece('c', 1200, 600)]
  const { frame } = put(pieces, 'desktop', 'boats')
  for (const one of pieces) expect(framesTouch(frame, frameOf(one, 'desktop', 'piece'))).toBe(false)
  const box = boxOf(frame)
  expect(box.top).toBeGreaterThanOrEqual(150)
  expect(box.bottom).toBeLessThanOrEqual(806) // where the Credit starts
  expect(box.left).toBeGreaterThanOrEqual(0)
  expect(box.right).toBeLessThanOrEqual(1500)
})

test('on a phone it then waits at the foot of the Board', () => {
  const { spot, frame } = put([piece('a', 100, 300), piece('b', 280, 900)], 'phone')
  expect(boxOf(frame).top).toBeGreaterThanOrEqual(950)
  expect(spot).toMatchObject({ x: 195, rotation: 0 })
})

test('the first picture on an empty Board has a size and a place', () => {
  for (const arrangement of ['desktop', 'phone'] as const) {
    const { frame } = put([], arrangement)
    const box = boxOf(frame)
    expect(box.left).toBeGreaterThanOrEqual(0)
    expect(box.right).toBeLessThanOrEqual(arrangement === 'desktop' ? 1500 : 390)
    expect(box.top).toBeGreaterThanOrEqual(100)
  }
})

test('on a full Board it shrinks to the largest patch that is left, or lies on top', () => {
  const rows = (gap: (x: number, y: number) => boolean) =>
    Array.from({ length: 11 * 8 }, (_, i) => ({ x: 75 + (i % 11) * 135, y: 190 + Math.floor(i / 11) * 85 }))
      .filter(({ x, y }) => !gap(x, y))
      .map(({ x, y }, i) => piece(`p${i}`, x, y, { stack: i }))
  // One picture is missing from the middle.
  const { spot, frame } = put(rows((x, y) => x === 750 && y === 445), 'desktop')
  expect(spot.width).toBeLessThan(150)
  expect(framesTouch(frame, { x: 750, y: 445, width: 150, height: 100, rotation: 0 })).toBe(true)
  const full = put(rows(() => false), 'desktop')
  expect(full.spot.stack).toBeGreaterThan(87)
  expect(boxOf(full.frame).right).toBeLessThanOrEqual(1500)
})
