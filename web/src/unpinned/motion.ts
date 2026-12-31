// The look and timing of "Unpinned". The pictures of the page being left come
// off their Pins and fall, and its lettering fades like ink; the next page's are
// pinned on, or going back rise from below. A Project's have no Pin to swing
// from, and come to rest at once. What both show slides from its old
// place to its new one, and the picture that leads to a Project glides across to
// become its first, or back to its Item. Only `transform` and `opacity` move.
import type { Copy } from './copies.ts'
import type { Picture } from './pictures.ts'

/** One animation of one element, which is made standing at its first moment. */
export type Move = {
  element: Element
  animation: Animation
  fades: boolean
  /** A picture of the next page: until it has arrived, this stands still. */
  awaits?: Picture
  /** How far in, in ms, it can be begun without a jump. A late picture need not sit out its delay as well. */
  still: number
}

/** A picture of the page being left, and its likeness. */
export type Leaving = { picture: Picture; copy: Copy }

/** The same thing on both pages: a Board's Item and the first picture of its Project. */
export type Pair = { item: Picture; first: Picture; alike: boolean }

/** Shapes this close, as the logarithm of their ratio, are taken to be one picture. */
const ALIKE = 0.16

const GLIDE = { duration: 620, delay: 40, easing: 'cubic-bezier(.45, .02, .16, 1)', fill: 'both' } as const
const SLIDE = { duration: 560, delay: 60, easing: 'cubic-bezier(.45, .02, .16, 1)', fill: 'backwards' } as const

/**
 * Which Item and which first picture are to be one: the `wanted` Item, which was
 * pressed on the way there or on an earlier visit, or else the one showing that
 * very file, or one of much its shape, the same words deciding between several.
 */
export function pairOf(board: Picture[], project: Picture[], path: string, wanted?: string): Pair | undefined {
  const first = project.find((picture) => picture.first)
  if (!first) return undefined
  const leads = board.filter((picture) => picture.paper && !picture.falling && picture.opens === path)
  const apart = (item: Picture) => Math.abs(Math.log((item.width * first.height) / (item.height * first.width)))
  const near = leads.filter((picture) => apart(picture) < ALIKE).sort((a, b) => apart(a) - apart(b))
  const item =
    leads.find((picture) => picture.id === wanted) ??
    leads.find((picture) => picture.file === first.file) ??
    near.find((picture) => first.words && picture.words === first.words) ??
    near[0]
  return item && { item, first, alike: apart(item) < ALIKE }
}

type Change = {
  olds: Leaving[]
  news: Picture[]
  pair?: Pair
  /** To a Project from a Board, or the other way. */
  toProject: boolean
  back: boolean
  /** Where the press was: what is nearest to it lets go first. */
  press: { x: number; y: number }
}

/**
 * Makes every animation, each into `moves` as it is made, so that they can all be
 * undone whatever happens. Returns the likenesses that are to give way to the
 * same thing on the next page, by the picture that takes their place.
 */
export function choreograph({ olds, news, pair, toProject, back, press }: Change, moves: Move[]) {
  function go(element: Element, frames: Keyframe[], options: KeyframeAnimationOptions, wait?: { awaits: Picture; still: number }) {
    const animation = element.animate(frames, options)
    animation.pause()
    moves.push({ element, animation, fades: 'opacity' in frames[0]!, still: 0, ...wait })
  }
  const far = Math.hypot(window.innerWidth, window.innerHeight)
  const wave = (picture: Picture, ms: number) => (ms * Math.hypot(picture.x - press.x, picture.y - press.y)) / far

  const taken = new Set<Picture>()
  const givesWay = new Map<Picture, Element>()

  if (pair) {
    const [old, next] = toProject ? [pair.item, pair.first] : [pair.first, pair.item]
    const { copy } = olds.find(({ picture }) => picture === old)!
    taken.add(old).add(next)
    copy.element.style.zIndex = '2147483647' // over whatever is falling
    go(copy.element, [{ transform: at(old, old) }, { transform: at(old, next) }], GLIDE)
    go(next.element, [{ transform: seen(next, at(next, old)) }, { transform: seen(next, at(next, next)) }], GLIDE)
    // The same picture stays solid until it has landed. Two different ones change over on the way.
    const [gone, going, coming, come] = pair.alike ? [0.9, 0.99, 0.8, 0.88] : [0.3, 0.5, 0.16, 0.36]
    const even = { ...GLIDE, easing: 'linear' }
    // The likeness glides over whether or not the next one is there, and stays solid until it is.
    const wait = { awaits: next, still: GLIDE.delay + GLIDE.duration * coming }
    go(
      copy.element,
      [{ opacity: 1 }, { opacity: 1, offset: gone }, { opacity: 0, offset: going }, { opacity: 0 }],
      even,
      wait,
    )
    go(
      next.element,
      [{ opacity: 0 }, { opacity: 0, offset: coming }, { opacity: 1, offset: come }, { opacity: 1 }],
      even,
      wait,
    )
    // The Item's Pin drops off as it leaves, or is put back as it lands.
    if (toProject && copy.pin) {
      const turn = copy.pinTurn
      go(
        copy.pin,
        [
          { opacity: 1, transform: `rotate(${turn}deg)` },
          { opacity: 0, transform: `translateY(60px) rotate(${turn + 50}deg)` },
        ],
        { duration: 300, easing: 'ease-in', fill: 'both' },
      )
    } else if (!toProject && pair.item.pin) {
      go(
        pair.item.pin,
        [
          { opacity: 0, transform: 'translateY(-26px) scale(1.5)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 220, delay: 600, easing: 'ease-in', fill: 'both' },
      )
    }
  }

  // What both pages show slides over, each to the nearest one like it.
  for (const { picture: old, copy } of olds) {
    if (old.paper) continue
    const next = news
      .filter((picture) => !picture.paper && picture.file === old.file && !taken.has(picture))
      .sort((a, b) => Math.hypot(a.x - old.x, a.y - old.y) - Math.hypot(b.x - old.x, b.y - old.y))[0]
    if (!next) continue
    taken.add(old).add(next)
    givesWay.set(next, copy.element)
    go(next.element, [{ transform: seen(next, at(next, old)) }, { transform: seen(next, at(next, next)) }], SLIDE, {
      awaits: next,
      still: SLIDE.delay,
    })
  }

  // Off they come: a swing on the last hold, then down.
  for (const { picture, copy } of olds) {
    if (taken.has(picture)) continue
    if (!picture.paper) {
      go(copy.element, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'both' })
      continue
    }
    const drop = window.innerHeight - picture.box.top + picture.box.height * 0.3 + 30
    const time = 330 + 260 * Math.sqrt(Math.max(0, window.innerHeight - picture.box.top) / window.innerHeight)
    if (picture.falling) {
      const gravity = 'cubic-bezier(.33, 0, .67, .33)'
      go(copy.element, [{ transform: hang(picture, 0), easing: gravity }, { transform: hang(picture, 0, 0, drop) }], {
        duration: time,
        fill: 'both',
      })
      continue
    }
    // It swings away from the side its Pin is on.
    const lean = picture.hangsBy.x > 2 ? -1 : picture.hangsBy.x < -2 ? 1 : either()
    const angle = lean * between(5, 11)
    go(
      copy.element,
      [
        { transform: hang(picture, 0), easing: 'ease-out' },
        { transform: hang(picture, angle), offset: 95 / (95 + time), easing: 'cubic-bezier(.5, 0, .95, .62)' },
        { transform: hang(picture, angle * between(1.6, 3.4), between(-24, 24) + lean * 10, drop) },
      ],
      { duration: 95 + time, delay: wave(picture, 190), fill: 'both' },
    )
  }

  // And up go the new ones: pinned on from close by, or risen from below when going back.
  // On a Board they swing on their Pins before they hang still.
  const start = olds.some(({ picture }) => picture.paper) ? 250 : 80
  for (const picture of news) {
    if (taken.has(picture)) continue
    const delay = start + wave(picture, 260) + between(0, 50)
    const { element, pin } = picture
    if (!picture.paper) {
      const wait = { awaits: picture, still: start + 60 }
      go(element, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: wait.still, fill: 'backwards' }, wait)
      continue
    }
    const side = either()
    const angle = side * between(3, 6)
    const to = (transform: string) => seen(picture, transform)
    const rest: Keyframe = { transform: to(hang(picture, 0)) }
    const swing: Keyframe[] = [
      { transform: to(hang(picture, -angle * 0.55)), offset: 0.66, easing: 'ease-in-out' },
      { transform: to(hang(picture, angle * 0.25)), offset: 0.84, easing: 'ease-in-out' },
      rest,
    ]
    if (back) {
      const below = window.innerHeight - picture.box.top + picture.box.height * 0.3 + 30
      const wait = { awaits: picture, still: Math.max(0, delay - 130) }
      const risen = {
        transform: to(hang(picture, angle * 4, between(-20, 20), below)),
        easing: 'cubic-bezier(.12, .62, .3, 1)',
      }
      go(
        element,
        toProject
          ? [risen, rest]
          : [risen, { transform: to(hang(picture, angle, 0, -10)), offset: 0.52, easing: 'ease-in-out' }, ...swing],
        { duration: toProject ? 560 : 760, delay: wait.still, fill: 'backwards' },
        wait,
      )
      continue
    }
    const wait = { awaits: picture, still: delay }
    go(
      element,
      toProject
        ? [{ transform: to(hang(picture, 0, 0, -16, 1.06)), easing: 'cubic-bezier(.2, .7, .3, 1)' }, rest]
        : [
            { transform: to(hang(picture, angle, 0, -16, 1.16)), easing: 'cubic-bezier(.3, 0, .5, 1)' },
            { transform: to(hang(picture, angle)), offset: 0.36, easing: 'ease-in-out' },
            ...swing,
          ],
      { duration: toProject ? 420 : 640, delay, fill: 'backwards' },
      wait,
    )
    go(element, [{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay, fill: 'backwards' }, wait)
    if (pin) {
      go(
        pin,
        [
          { opacity: 0, transform: 'translateY(-22px) scale(1.7)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 170, delay: delay + 130, easing: 'ease-in', fill: 'backwards' },
        wait,
      )
    }
  }

  return givesWay
}

/**
 * The transform that puts `me` where `other` is, at its turn and width. At
 * `other === me` it is where `me` is already.
 */
const at = (me: Picture, other: Picture) =>
  `translate(${other.x - me.x}px, ${other.y - me.y}px) rotate(${other.turn}deg) scale(${other.width / me.width})`

/**
 * For the page's own elements, which are turned already: the transform is given
 * as seen in the window, turn included.
 */
const seen = (picture: Picture, transform: string) => `rotate(${-picture.turn}deg) ${transform}`

/**
 * Turned `angle` degrees about what it hangs by, and carried `x` across and `y`
 * down from there. Its own turn is included.
 */
function hang({ hangsBy, turn }: Picture, angle: number, x = 0, y = 0, scale = 1) {
  return `translate(${hangsBy.x + x}px, ${hangsBy.y + y}px) rotate(${angle}deg) scale(${scale}) translate(${-hangsBy.x}px, ${-hangsBy.y}px) rotate(${turn}deg)`
}

const between = (low: number, high: number) => low + Math.random() * (high - low)
const either = () => (Math.random() < 0.5 ? -1 : 1)
