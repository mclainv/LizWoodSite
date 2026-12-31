// Watches the router and gives each change of public page the motion. React takes
// the old page away in the same step that draws the new one, so the router is
// asked for the moment before that: its pictures are copied then, and the copies
// are laid over the new page, which is there and working from the start.
import type { AnyRouter, ParsedLocation } from '@tanstack/react-router'
import { copyOf } from './copies.ts'
import { choreograph, pairOf, type Leaving, type Move } from './motion.ts'
import { picturesIn, type Picture } from './pictures.ts'

/** How long a picture that is still on its way is waited for. After that it shows when it comes, without motion. */
const PATIENCE = 5000
/** How long the page being left stays up for a Project's main picture, rather than give way to bare paper. */
const STAY = 1200
/** Longer than any of the motion lasts, for an animation that never says it is done. */
const LONGEST = 4000

/** The page left behind, from the moment before React takes it away. */
type Left = {
  pictures: Leaving[]
  path: string
  project: boolean
  back: boolean
  press?: { x: number; y: number }
  pressed?: string
}

type Motion = {
  /** At once, to where it was going. */
  finish: () => void
  /** A press: what is under it stays put until it is let go, so that the press finds it. */
  press: (target: Element) => void
}

/** Returns how to stop watching. `layer` is where the copies go: empty, inert, over the page. */
export function unpinPages(router: AnyRouter, layer: HTMLElement) {
  let left: Left | undefined
  let motion: Motion | undefined
  let press: Left['press']
  let pressed: string | undefined
  /** For each Project, the Item last pressed to open it, which it goes back to. */
  const openedBy = new Map<string, string>()

  function leave(path: string, back: boolean) {
    const page = publicPage()
    if (!page || !canMove()) return
    const pictures = picturesIn(page).flatMap((picture) => {
      const copy = copyOf(picture)
      return copy ? [{ picture, copy }] : []
    })
    left = { pictures, path, project: isProject(page), back, press, pressed }
  }

  function arrive(path: string) {
    const from = left
    left = undefined
    press = pressed = undefined
    const page = publicPage()
    if (!from || !page) return
    motion = start(page, from, path)
  }

  function start(page: HTMLElement, from: Left, path: string): Motion {
    const olds = from.pictures
    const news = picturesIn(page)
    const toProject = isProject(page)
    const board = toProject ? olds.map(({ picture }) => picture) : news
    const project = toProject ? news : olds.map(({ picture }) => picture)
    const projectPath = decodeURI(toProject ? path : from.path)
    const pair =
      toProject === from.project
        ? undefined
        : pairOf(board, project, projectPath, toProject ? from.pressed : openedBy.get(projectPath))
    if (pair && toProject && pair.item.id) openedBy.set(projectPath, pair.item.id)

    let over = false
    /** Something is pressed, and all that is not under it is at rest already. */
    let held = false
    const moves: Move[] = []
    const stops: (() => void)[] = []
    function after(ms: number, then: () => void) {
      const timer = setTimeout(then, ms)
      stops.push(() => clearTimeout(timer))
    }
    function on(target: EventTarget, type: string, then: () => void) {
      target.addEventListener(type, then, true)
      stops.push(() => target.removeEventListener(type, then, true))
    }

    // Under the copies the new page is already in place, its own pictures held
    // at their first moment. What rises from below it must not make it longer.
    function finish() {
      if (over) return
      over = true
      for (const { animation } of moves) animation.cancel()
      for (const stop of stops) stop()
    }

    function setUp() {
      page.style.overflow = 'clip'
      stops.push(() => page.style.removeProperty('overflow'))
      layer.replaceChildren(...olds.map(({ copy }) => copy.element))
      stops.push(() => layer.replaceChildren())
      const press = from.press ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.4 }
      return choreograph({ olds, news, pair, toProject, back: from.back, press }, moves)
    }

    function hold(target: Element) {
      // Once over, pausing what was cancelled would set it going again.
      if (over) return
      const control = target.closest('a[href], button')
      const under = moves.filter(
        ({ element, fades }) => !fades && control && (element.contains(control) || control.contains(element)),
      )
      if (under.length === 0) return finish()
      held = true
      layer.replaceChildren()
      for (const move of moves) {
        if (under.includes(move)) move.animation.pause()
        else move.animation.cancel()
      }
      // Let go once the click it makes has found it, or when the press turns into something else.
      on(window, 'click', finish)
      on(window, 'pointercancel', finish)
      on(window, 'pointerup', () => after(300, finish))
      const began = press!
      const moved = (event: Event) => {
        const { clientX, clientY } = event as PointerEvent
        if (Math.hypot(clientX - began.x, clientY - began.y) > 5) finish()
      }
      window.addEventListener('pointermove', moved, true)
      stops.push(() => window.removeEventListener('pointermove', moved, true))
    }

    // The copies stay where they are, so anything that moves the page under them ends it.
    const { scrollX, scrollY, innerWidth } = window
    on(window, 'scroll', () => (window.scrollX !== scrollX || window.scrollY !== scrollY) && finish())
    on(window, 'resize', () => window.innerWidth !== innerWidth && finish())

    /**
     * On the way to a Board, what leaves goes at once, which gives the next page's
     * pictures the time to arrive. A Project has one that matters most, so there it
     * goes when that has come. Each is shown when it has arrived: none waits for another.
     */
    async function play(givesWay: ReturnType<typeof setUp>) {
      after(STAY + PATIENCE + LONGEST, finish)
      const main = toProject && news.find(({ first }) => first)
      if (main) {
        await Promise.race([arrival(main), new Promise<void>((done) => after(STAY, done))])
        if (over || held) return
      }
      const began = performance.now()
      const patience = new Promise<void>((done) => after(PATIENCE, done))
      const awaited = new Set(moves.map((move) => move.awaits))
      await Promise.all(
        [...awaited].map(async (picture) => {
          if (picture) await Promise.race([arrival(picture), patience])
          if (over || held) return
          if (picture) givesWay.get(picture)?.remove()
          const elapsed = performance.now() - began
          const its = moves.filter((move) => move.awaits === picture)
          for (const { animation, still } of its) {
            const from = Math.min(elapsed, still)
            if (Number(animation.currentTime) < from) animation.currentTime = from
            animation.play()
          }
          await Promise.allSettled(its.map(({ animation }) => animation.finished))
        }),
      )
      if (!held) finish()
    }

    // Whatever goes wrong, the page is not left held.
    try {
      play(setUp()).catch(finish)
    } catch (error) {
      finish()
      throw error
    }
    return { finish, press: hold }
  }

  const stops = [
    router.subscribe('onBeforeLoad', () => {
      motion?.finish()
      left = motion = undefined
    }),
    // The last moment the old page is in the document: React has yet to draw the next.
    router.subscribe('onBeforeRouteMount', ({ fromLocation, toLocation, pathChanged }) => {
      // Not the first page of a visit, and not a change within a page.
      if (!fromLocation || !pathChanged) return
      leave(addressOf(fromLocation), toLocation.state.__TSR_index < fromLocation.state.__TSR_index)
    }),
    // The next page is drawn and scrolled to its place, and nothing has been painted since.
    router.subscribe('onRendered', ({ toLocation }) => {
      arrive(addressOf(toLocation)) // the router reports what this throws
    }),
  ]

  function pointerDown(event: PointerEvent) {
    press = { x: event.clientX, y: event.clientY }
    motion?.press(event.target as Element)
  }

  function clicked(event: MouseEvent) {
    const target = event.target as Element
    pressed = target.closest<HTMLElement>('[data-piece]')?.dataset.piece
    // From the keyboard there is no pointer: what was pressed says where.
    if (event.detail === 0) {
      const box = target.getBoundingClientRect()
      press = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }
  }

  window.addEventListener('pointerdown', pointerDown, true)
  window.addEventListener('click', clicked, true)

  return () => {
    motion?.finish()
    for (const stop of stops) stop()
    window.removeEventListener('pointerdown', pointerDown, true)
    window.removeEventListener('click', clicked, true)
  }
}

/** When a picture can be drawn, its Pin included, or never will be. A video has its own way of waiting. */
async function arrival({ content, pin }: Picture) {
  const images = [content, pin?.querySelector('img')].filter((image) => image instanceof HTMLImageElement)
  await Promise.allSettled(
    images.map(async (image) => {
      if (!image.complete) {
        await new Promise((done) => {
          image.addEventListener('load', done, { once: true })
          image.addEventListener('error', done, { once: true })
        })
      }
      await image.decode?.()
    }),
  )
}

/** As links have it, which in the preview is more than the path of the page. */
const addressOf = ({ publicHref }: ParsedLocation) => new URL(publicHref, window.location.href).pathname

/** A Board or a Project's page: what has the paper. The Editor and the not-found page have none. */
const publicPage = () => document.querySelector<HTMLElement>('[data-paper]')?.parentElement ?? undefined

const isProject = (page: HTMLElement) => page.querySelector('[data-entry]') !== null

const canMove = () =>
  typeof Element.prototype.animate === 'function' &&
  typeof DOMMatrix === 'function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches
