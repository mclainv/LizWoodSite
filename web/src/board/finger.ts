// What a finger on a picture means, on the site and in the Editor: a tap, a
// swipe that scrolls, or a hold or a pull sideways that lifts the picture.
import type { Point } from './coordinates.ts'

/** A finger that stays still this long lifts what is under it, in ms. */
export const HOLD = 280
/** Until it has gone this far, in screen px, a finger is still. */
const STILL = 9

/** What the way a finger has gone means so far. */
export function meaning(from: Point, to: Point, scrolls: boolean): 'nothing yet' | 'lift' | 'scroll' {
  const [across, down] = [Math.abs(to.x - from.x), Math.abs(to.y - from.y)]
  if (Math.hypot(across, down) <= STILL) return 'nothing yet'
  return !scrolls || across > 1.3 * down ? 'lift' : 'scroll'
}
